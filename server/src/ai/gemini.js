import { GoogleGenAI, Type } from '@google/genai';
import { CADENCE, ADJACENCY, STD, SEASONS, monthFromOffset } from '../engine/referenceData.js';
import {
  buildServiceHistory,
  getEligibleCandidates,
  getLedgerStats,
  getTypicalDays,
  computeNextDueText
} from '../engine/history.js';
import { validatePassportOutput, runAgentGuardrails } from '../engine/guardrails.js';
import { buildTemplatePassport, buildTemplateNudge } from '../engine/templates.js';

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const AI_TIMEOUT_MS = 7000;

function withTimeout(promise, ms = AI_TIMEOUT_MS) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Gemini timed out after ${ms}ms`)), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function extractJson(text) {
  if (!text) return null;
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

// 8.1 Passport Writer (Gemini + grounding & wording gates + deterministic template fallback)
export async function generatePassportWithAI({ category, receipt, note, inputMode = 'typed', state, forceTemplate = false }) {
  const std = STD[category] || STD['AC service'];
  const cleanNote = (note || '').slice(0, 200);
  const jobDay = Number(state.days || 0);
  const nextDueText = computeNextDueText(state, category, jobDay);

  if (forceTemplate) {
    return {
      passport: buildTemplatePassport({ category, receipt, note: cleanNote, state, inputMode }),
      gateErrors: ['Template mode requested'],
      aiUsed: false
    };
  }

  const ai = getClient();
  if (!ai) {
    return {
      passport: buildTemplatePassport({ category, receipt, note: cleanNote, state, inputMode }),
      gateErrors: ['GEMINI_API_KEY missing'],
      aiUsed: false
    };
  }

  const noteCaveat =
    inputMode === 'voice'
      ? 'Note was spoken via voice dictation (may be in Hindi, Hinglish, or Indian English and may contain minor speech-to-text transcription errors); understand the meaning gently and write the Passport output in clear plain English.'
      : 'Note was typed by the customer (may be in English, Hinglish, or Hindi); write the Passport output in clear plain English.';

  const prompt = `You are writing a plain-language customer Home Passport for a completed home service.
STRICT RULES:
1. Use ONLY customer-side inputs provided below (receipt line, customer note, and standard package checklist). Never invent work or mention any service professional's comments.
2. Every item in "covered" MUST be grounded directly in words/concepts from the receipt line, customer note, or standard package checklist.
3. NEVER include prices, currency symbols (₹, $), percent signs (%), offers, discounts, coupons, memberships, "free", or "plus".
4. NEVER include any day count or the word "day" or "days". Use "first week" or plain language instead.
5. Each string must be short (under 80 characters).
6. Return ONLY valid JSON matching:
{
  "covered": ["3 to 4 short items"],
  "watch": ["1 to 3 short things to watch for in the first week"],
  "notIncluded": ["1 to 3 short items not included in this service"]
}

Service category: ${category}
Customer receipt line: ${receipt || std.sampleReceipt}
Customer note: ${cleanNote || '(none)'} (${noteCaveat})
Standard package checklist: ${JSON.stringify(std.steps)}
Standard watch items: ${JSON.stringify(std.watch)}
Standard not-included items: ${JSON.stringify(std.not)}`;

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2
        }
      })
    );

    const parsed = extractJson(response.text);
    const gate = validatePassportOutput(parsed, { category, receipt: receipt || std.sampleReceipt, note: cleanNote });

    if (!gate.valid) {
      return {
        passport: buildTemplatePassport({ category, receipt, note: cleanNote, state, inputMode }),
        gateErrors: gate.errors,
        aiUsed: false
      };
    }

    return {
      passport: {
        id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        item: std.item,
        name: category,
        jobDay,
        done: parsed.covered.slice(0, 4),
        watch: parsed.watch.slice(0, 3),
        no: parsed.notIncluded.slice(0, 3),
        src: 'ai',
        modelVersion: MODEL,
        receipt: receipt || std.sampleReceipt,
        note: cleanNote,
        inputMode,
        nextDueText
      },
      gateErrors: [],
      aiUsed: true
    };
  } catch (err) {
    return {
      passport: buildTemplatePassport({ category, receipt, note: cleanNote, state, inputMode }),
      gateErrors: [`Gemini API error: ${err.message}`],
      aiUsed: false
    };
  }
}

// 8.2 Read-only tools for the Home Care Agent
function buildToolExecutor(state, history, eligible) {
  return {
    get_service_history: () => ({
      entries: history.map((h) => ({
        category: h.category,
        track: h.track,
        source: h.source,
        trigger: h.trigger,
        prior: Boolean(h.prior),
        seasonal_prior: Boolean(h.seasonal_prior),
        due_in_days: h.due_in_days,
        days_since_service: h.days_since_service,
        usual_gap_days: h.usual_gap_days ?? null
      })),
      eligible_categories: eligible.map((e) => ({
        category: e.category,
        trigger: e.trigger,
        track: e.track,
        prior: Boolean(e.prior)
      }))
    }),
    get_home_profile: () => ({
      city: state.profile?.city || 'Pune',
      home_type: 'not asked',
      home_size: 'not asked',
      who_handles_repairs: 'not asked',
      items_known: state.profile?.items || {},
      num_acs: state.profile?.acs || 1,
      pets: Boolean(state.profile?.pets),
      children: Boolean(state.profile?.kids),
      allergies: Boolean(state.profile?.allergy),
      upcoming_change: state.profile?.move || 'none'
    }),
    get_cadence_and_adjacency_rules: () => ({
      cadence: CADENCE.filter((c) => c.type === 'periodic').map((c) => ({
        category: c.category,
        track: c.track,
        interval_text: c.interval_text,
        season_hint: c.season_hint,
        effective_typical_days: getTypicalDays(state, c.category)
      })),
      reactive_never_nudged: ['Electrician', 'Plumber', 'Carpenter'],
      adjacency: ADJACENCY.map((a) => ({
        after: a.after_category,
        suggest: a.suggest,
        within_window: 'about 1 month'
      }))
    }),
    get_seasonal_context: () => ({
      city: state.profile?.city || 'Pune',
      season: state.season,
      season_label: SEASONS[state.season]?.label || 'Neutral',
      approximate_month: monthFromOffset(state.season, state.days, 0)
    }),
    get_nudge_ledger: () => getLedgerStats(state)
  };
}

const AGENT_TOOL_DECLARATIONS = [
  {
    name: 'get_service_history',
    description: 'Read customer service history entries with category, source, trigger, timing, and prior flag.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'get_home_profile',
    description: 'Read inference-first home profile (known items, pets, children, allergies, upcoming change).',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'get_cadence_and_adjacency_rules',
    description: 'Read periodic cadence rules, track, adjusted sofa interval, reactive blocklist, and adjacency rules.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'get_seasonal_context',
    description: 'Read city, current season, and approximate month.',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'get_nudge_ledger',
    description: 'Read rolling 90-day home/salon/total nudge counts, caps, quiet time left per track, and muted categories.',
    parameters: { type: Type.OBJECT, properties: {} }
  }
];

const AGENT_SYSTEM_PROMPT = `You are the Home Care Agent for Home Next Copilot.
You MUST call ALL FIVE read-only tools before deciding:
1. get_service_history
2. get_home_profile
3. get_cadence_and_adjacency_rules
4. get_seasonal_context
5. get_nudge_ledger

After reading all five tools, decide whether to send at most ONE nudge or hold.
STRICT RULES:
- Never nudge reactive services (Electrician, Plumber, Carpenter).
- Hold if no category is eligible, or if a cap or quiet period applies, or if unsure.
- Explain your reason in ONE sentence starting with "Because".
- Use months, weeks, or seasons ONLY. NEVER use any number of days or the word "day" or "days".
- NEVER use price, offer, discount, coupon, membership, free, plus, %, ₹, or $.
- For "prior" entries (owned, date unknown), ask lightly and NEVER claim a past date.
- For Salon, use neutral wording that does not assume gender or appearance.
- Return ONLY a JSON object:
{
  "action": "nudge" | "hold",
  "title": "max 8 words, under 70 chars",
  "body": "max 25 words, a gentle question, under 180 chars",
  "reason": "Starts with Because...",
  "category": "Exact category name from service history (or empty string if hold)"
}`;

// 8.2 Home Care Agent orchestration with 5 tools, 12 guardrails, 1x regeneration, and template fallback
export async function runHomeCareAgent(state, { triggerName = 'manual', forceFallback = false } = {}) {
  const startedAt = Date.now();
  const history = buildServiceHistory(state);
  const eligible = getEligibleCandidates(state, history);
  const tools = buildToolExecutor(state, history, eligible);
  const trace = [];

  const runAllToolsDeterministically = () => {
    const names = [
      'get_service_history',
      'get_home_profile',
      'get_cadence_and_adjacency_rules',
      'get_seasonal_context',
      'get_nudge_ledger'
    ];
    for (const name of names) {
      if (!trace.some((t) => t.tool === name)) {
        trace.push({ tool: name, args: {}, result: tools[name]() });
      }
    }
  };

  let draft = null;
  let src = 'ai';
  const ai = forceFallback ? null : getClient();

  if (ai) {
    try {
      const contents = [
        {
          role: 'user',
          parts: [
            {
              text: `Trigger: ${triggerName}. Please call all 5 read-only tools to inspect the customer's home state, then return your final decision JSON.`
            }
          ]
        }
      ];

      // Up to 4 tool-calling turns
      for (let turn = 0; turn < 4; turn++) {
        const resp = await withTimeout(
          ai.models.generateContent({
            model: MODEL,
            contents,
            config: {
              systemInstruction: AGENT_SYSTEM_PROMPT,
              tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
              temperature: 0.2
            }
          })
        );

        const calls = resp.functionCalls;
        if (calls && calls.length > 0) {
          contents.push({
            role: 'model',
            parts: calls.map((c) => ({ functionCall: { name: c.name, args: c.args || {} } }))
          });

          const responseParts = [];
          for (const call of calls) {
            const fn = tools[call.name];
            const result = fn ? fn(call.args || {}) : { error: 'Unknown tool' };
            trace.push({ tool: call.name, args: call.args || {}, result });
            responseParts.push({
              functionResponse: { name: call.name, response: result }
            });
          }
          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        draft = extractJson(resp.text);
        break;
      }

      // Ensure all 5 tools appear in trace for inspector transparency
      runAllToolsDeterministically();

      // Run guardrails; if copy check fails, regenerate ONCE
      if (draft) {
        const firstCheck = runAgentGuardrails({ draft, state, history, eligible });
        if (firstCheck.copyFailed) {
          const regenResp = await withTimeout(
            ai.models.generateContent({
              model: MODEL,
              contents: [
                ...contents,
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Your draft failed a guardrail check: ${firstCheck.reason}. Regenerate the JSON once. Do NOT use any day counts, the word "day"/"days", or any price/offer/discount words. Ensure reason starts with "Because".`
                    }
                  ]
                }
              ],
              config: {
                systemInstruction: AGENT_SYSTEM_PROMPT,
                responseMimeType: 'application/json',
                temperature: 0.1
              }
            })
          );
          const secondDraft = extractJson(regenResp.text);
          if (secondDraft) {
            draft = secondDraft;
            src = 'ai_regenerated';
          }
        }
      }
    } catch (err) {
      runAllToolsDeterministically();
      trace.push({ tool: 'gemini_error', args: {}, result: { error: err.message } });
      draft = null;
    }
  } else {
    runAllToolsDeterministically();
  }

  // Evaluate draft through guardrails, or fallback to deterministic template
  let guardResult = draft ? runAgentGuardrails({ draft, state, history, eligible }) : null;

  if (!guardResult || guardResult.copyFailed) {
    // Fallback to deterministic rule-based template
    src = 'template';
    if (eligible.length > 0) {
      const templateDraft = buildTemplateNudge(eligible[0], state);
      guardResult = runAgentGuardrails({ draft: templateDraft, state, history, eligible });
    } else {
      guardResult = {
        outcome: 'hold',
        reason: 'No eligible service due right now',
        checks: [{ name: 'eligibility', passed: true, detail: 'No eligible service in window; holding.' }],
        copyFailed: false
      };
    }
  }

  const durationMs = Date.now() - startedAt;

  if (guardResult.outcome === 'holdout') {
    return {
      status: 'done',
      decision: null,
      holdoutDecision: guardResult.decision,
      holdoutLogged: true,
      trace,
      checks: guardResult.checks,
      src,
      durationMs
    };
  }

  if (guardResult.outcome === 'nudge') {
    return {
      status: 'done',
      decision: guardResult.decision,
      holdoutLogged: false,
      trace,
      checks: guardResult.checks,
      src,
      durationMs
    };
  }

  return {
    status: 'done',
    decision: {
      action: 'hold',
      reason: guardResult.reason || 'Nothing is due right now'
    },
    holdoutLogged: false,
    trace,
    checks: guardResult.checks,
    src,
    durationMs
  };
}
