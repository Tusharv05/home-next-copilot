import { GoogleGenAI, Type } from '@google/genai';
import { CADENCE, ADJACENCY, STD, SEASONS, monthFromOffset, getServiceCopy } from '../engine/referenceData.js';
import {
  buildServiceHistory,
  getEligibleCandidates,
  getLedgerStats,
  getTypicalDays,
  computeNextDueText
} from '../engine/history.js';
import { validatePassportOutput, runAgentGuardrails } from '../engine/guardrails.js';
import { buildTemplatePassport, buildTemplateNudge } from '../engine/templates.js';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const RETIRED_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-1.5-flash']);
const AI_TIMEOUT_MS = 7500;

export function resolveModelName() {
  const configured = (process.env.GEMINI_MODEL || '').trim();
  if (!configured || RETIRED_MODELS.has(configured)) {
    return DEFAULT_MODEL;
  }
  return configured;
}

function withTimeout(promise, ms = AI_TIMEOUT_MS) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`gemini_timeout (${ms}ms)`);
        err.code = 'GEMINI_TIMEOUT';
        reject(err);
      }, ms);
    })
  ]).finally(() => clearTimeout(timer));
}

function getClient(overrideKey) {
  const apiKey = (overrideKey !== undefined ? overrideKey : process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function classifyError(err) {
  if (!err) return { code: 'gemini_error', httpStatus: null };
  if (err.code === 'GEMINI_TIMEOUT' || /timed out|timeout/i.test(err.message || '')) {
    return { code: 'gemini_timeout', httpStatus: 408 };
  }
  const status = err.status || err.statusCode || (String(err.message || '').match(/\b(400|401|403|404|429|500|503)\b/)?.[1] ? Number(String(err.message).match(/\b(400|401|403|404|429|500|503)\b/)[1]) : null);
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(err.message || '')) {
    return { code: 'gemini_auth_invalid', httpStatus: status || 400 };
  }
  if (status === 404) return { code: 'gemini_model_not_found', httpStatus: 404 };
  if (status === 429) return { code: 'gemini_rate_limited', httpStatus: 429 };
  return { code: status ? `gemini_http_${status}` : 'gemini_error', httpStatus: status };
}

export function extractJson(text) {
  if (!text) return null;
  const cleaned = String(text)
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

function logAiCall(entry) {
  console.log('[AI_CALL]', JSON.stringify(entry));
}

const PASSPORT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    covered: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 4 short items covered in this service, grounded in receipt, note, or checklist.'
    },
    watch: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 short things to watch for in the first week, reflecting any fault or issue in the customer note.'
    },
    notIncluded: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1 to 3 short items not included in this service.'
    }
  },
  required: ['covered', 'watch', 'notIncluded']
};

const AGENT_DECISION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    action: { type: Type.STRING, enum: ['nudge', 'hold'] },
    title: { type: Type.STRING },
    body: { type: Type.STRING },
    reason: { type: Type.STRING },
    category: { type: Type.STRING }
  },
  required: ['action', 'title', 'body', 'reason', 'category']
};

// 8.1 Passport Writer (Gemini structured output + 1x retry + grounding & wording gates + template fallback)
export async function generatePassportWithAI({
  category,
  receipt,
  note,
  inputMode = 'typed',
  state,
  forceTemplate = false,
  apiKeyOverride
}) {
  const std = STD[category] || STD['AC service'];
  const cleanReceipt = (receipt || std.sampleReceipt).slice(0, 200);
  const cleanNote = (note || '').slice(0, 200);
  const jobDay = Number(state.days || 0);
  const nextDueText = computeNextDueText(state, category, jobDay);
  const model = resolveModelName();

  if (forceTemplate) {
    const fallback = buildTemplatePassport({ category, receipt: cleanReceipt, note: cleanNote, state, inputMode });
    fallback.fallbackReason = 'template_requested';
    return { passport: fallback, gateErrors: ['template_requested'], fallbackReason: 'template_requested', aiUsed: false };
  }

  const ai = getClient(apiKeyOverride);
  if (!ai) {
    const fallback = buildTemplatePassport({ category, receipt: cleanReceipt, note: cleanNote, state, inputMode });
    fallback.fallbackReason = 'missing_api_key';
    return { passport: fallback, gateErrors: ['missing_api_key'], fallbackReason: 'missing_api_key', aiUsed: false };
  }

  const noteCaveat =
    inputMode === 'voice'
      ? 'Note was spoken via voice dictation (may be in Hindi, Hinglish, or Indian English with minor transcription errors); translate the meaning cleanly into plain English.'
      : 'Note was typed by the customer (may be in Hindi, Hinglish, or English); translate the meaning cleanly into plain English.';

  const basePrompt = `You are writing a plain-language customer Home Passport for a completed home service.
STRICT RULES:
1. Use ONLY customer-side inputs below (receipt line, customer note, and standard package checklist). Never invent work or mention technician remarks.
2. Every item in "covered" MUST reuse key words from the receipt line, customer note, or standard package checklist.
3. IMPORTANT — USE THE CUSTOMER NOTE: If the customer note mentions any issue, symptom, or fault (in English, Hindi, or Hinglish — for example dripping water / "paani tapak raha", dust on outdoor unit / "bahut dhool", noise, slow flow, odour), you MUST reflect that specific issue in plain English inside the "watch" list (e.g., "No water dripping from the indoor unit", "Outdoor unit stays clear of dust build-up").
4. NEVER include prices, currency symbols (₹, $), percent signs (%), offers, discounts, coupons, memberships, "free", or "plus".
5. NEVER include any day count or the word "day" or "days". Use "first week" or plain language instead.
6. Keep every bullet short (under 80 characters) and clear.

Service category: ${category}
Customer receipt line: ${cleanReceipt}
Customer note: ${cleanNote || '(none)'} (${noteCaveat})
Standard package checklist: ${JSON.stringify(std.steps)}
Standard watch items: ${JSON.stringify(std.watch)}
Standard not-included items: ${JSON.stringify(std.not)}`;

  const deadline = Date.now() + 7500;
  let lastReason = 'gemini_error';
  let lastErrors = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 1200) {
      lastReason = 'gemini_timeout';
      break;
    }

    const prompt =
      attempt === 1
        ? basePrompt
        : `${basePrompt}\n\nYour previous draft was rejected (${lastErrors.join('; ')}). Fix those exact issues: keep covered items grounded in the checklist/receipt/note, never use price/offer words or the word "day"/"days", and reflect any fault from the note in "watch".`;

    const t0 = Date.now();
    let httpStatus = 200;
    let parsed = null;
    let rejectedBy = null;

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: PASSPORT_RESPONSE_SCHEMA,
            temperature: 0.2
          }
        }),
        Math.min(remaining, 6500)
      );

      parsed = extractJson(response.text);
      if (!parsed) {
        rejectedBy = 'schema_invalid';
        lastReason = 'schema_invalid';
        lastErrors = ['Response did not parse as JSON'];
        logAiCall({ kind: 'passport', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: false, rejectedBy });
        continue;
      }

      const gate = validatePassportOutput(parsed, { category, receipt: cleanReceipt, note: cleanNote });
      if (!gate.valid) {
        const firstErr = gate.errors[0] || 'validation_failed';
        rejectedBy = /Ungrounded/i.test(firstErr)
          ? 'guardrail:grounding'
          : /day/i.test(firstErr)
            ? 'guardrail:no_day_counts'
            : /Banned/i.test(firstErr)
              ? 'guardrail:copy_filter'
              : 'schema_invalid';
        lastReason = rejectedBy;
        lastErrors = gate.errors;
        logAiCall({ kind: 'passport', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: true, rejectedBy, detail: firstErr });
        continue;
      }

      logAiCall({ kind: 'passport', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: true, rejectedBy: null });

      return {
        passport: {
          id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          item: std.item,
          name: category,
          jobDay,
          done: parsed.covered.slice(0, 4),
          watch: parsed.watch.slice(0, 3),
          no: parsed.notIncluded.slice(0, 3),
          src: 'gemini',
          modelVersion: model,
          fallbackReason: null,
          receipt: cleanReceipt,
          note: cleanNote,
          inputMode,
          nextDueText
        },
        gateErrors: [],
        fallbackReason: null,
        aiUsed: true
      };
    } catch (err) {
      const info = classifyError(err);
      httpStatus = info.httpStatus;
      rejectedBy = info.code;
      lastReason = info.code;
      lastErrors = [err.message || info.code];
      logAiCall({ kind: 'passport', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: false, rejectedBy, error: err.message });
      // Do not retry auth or 404 errors
      if (info.code === 'gemini_auth_invalid' || info.code === 'gemini_model_not_found' || info.code === 'gemini_timeout') {
        break;
      }
    }
  }

  const fallback = buildTemplatePassport({ category, receipt: cleanReceipt, note: cleanNote, state, inputMode });
  fallback.fallbackReason = lastReason;
  return {
    passport: fallback,
    gateErrors: lastErrors,
    fallbackReason: lastReason,
    aiUsed: false
  };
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

const AGENT_SYSTEM_PROMPT = `You are the Home Care Agent for Home Next Copilot.
You are given the outputs of all 5 read-only tools:
1. get_service_history
2. get_home_profile
3. get_cadence_and_adjacency_rules
4. get_seasonal_context
5. get_nudge_ledger

Decide whether to send at most ONE nudge or hold.
STRICT RULES:
- Never nudge reactive services (Electrician, Plumber, Carpenter).
- Hold if eligible_categories is empty, or if a cap or quiet period applies, or if unsure.
- If eligible_categories is non-empty and under caps with no quiet period, pick the TOP eligible category (exact category string from eligible_categories[0]).
- Keep natural English phrasing: use an article plus lowercase noun phrase inside sentences (e.g., "Time for a bathroom cleaning?", "Your bathroom was last cleaned about 3 months ago", "Time for an AC service?", "Your water purifier was last serviced..."). NEVER put a raw Title Case category name in the middle of a sentence (never "Your Bathroom was last done" or "Time for Geyser?"), and NEVER lowercase "AC".
- Explain your reason in ONE sentence starting with "Because".
- Use months, weeks, or seasons ONLY. NEVER use any number of days or the word "day" or "days".
- NEVER use price, offer, discount, coupon, membership, free, plus, %, ₹, or $.
- For "prior" entries (owned, date unknown), ask lightly and NEVER claim a past date.
- For Salon, use neutral wording that does not assume gender or appearance.`;

// 8.2 Home Care Agent orchestration (5 read-only tools + Gemini structured decision + 12 guardrails + 1x retry + template fallback)
export async function runHomeCareAgent(
  state,
  { triggerName = 'manual', forceFallback = false, fallbackReasonOverride = null, apiKeyOverride } = {}
) {
  const startedAt = Date.now();
  const model = resolveModelName();
  const history = buildServiceHistory(state);
  const eligible = getEligibleCandidates(state, history);
  const tools = buildToolExecutor(state, history, eligible);

  // Execute all 5 read-only tools deterministically and record in trace
  const toolOrder = [
    'get_service_history',
    'get_home_profile',
    'get_cadence_and_adjacency_rules',
    'get_seasonal_context',
    'get_nudge_ledger'
  ];
  const toolOutputs = {};
  const trace = [];
  for (const name of toolOrder) {
    const result = tools[name]();
    toolOutputs[name] = result;
    trace.push({ tool: name, args: {}, result });
  }

  // Fast-path hold if nothing is eligible at all (saves AI quota & latency)
  if (eligible.length === 0) {
    const durationMs = Date.now() - startedAt;
    return {
      status: 'done',
      decision: { action: 'hold', reason: 'No eligible service due right now' },
      holdoutLogged: false,
      trace,
      checks: [{ name: 'eligibility', passed: true, detail: 'No eligible service in window; holding.' }],
      src: 'rule',
      fallbackReason: null,
      durationMs
    };
  }

  let draft = null;
  let src = 'gemini';
  let fallbackReason = fallbackReasonOverride;
  const ai = forceFallback ? null : getClient(apiKeyOverride);

  if (!ai && !fallbackReason) {
    fallbackReason = forceFallback ? 'template_requested' : 'missing_api_key';
  }

  if (ai) {
    const copyHint = getServiceCopy(eligible[0].category);
    const basePrompt = `Trigger: ${triggerName}
Read-only tool outputs:
${JSON.stringify(toolOutputs, null, 2)}

Preferred phrasing for ${eligible[0].category}:
- Noun phrase with article: "${copyHint.title}"
- Past-tense history opener: "${copyHint.history}"
- Reason phrase: "${copyHint.reason_phrase}"

Choose action "nudge" for the top eligible category (${eligible[0].category}, trigger: ${eligible[0].trigger}) unless a cap or quiet period blocks it, in which case choose "hold". Return JSON matching the schema.`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const t0 = Date.now();
      let httpStatus = 200;
      let rejectedBy = null;
      const prompt =
        attempt === 1
          ? basePrompt
          : `${basePrompt}\n\nYour previous draft failed a guardrail check (${fallbackReason}). Regenerate once: reason MUST start with "Because", title <= 70 chars, body <= 180 chars, NO word "day"/"days", NO price/offer/discount words, and category MUST be "${eligible[0].category}".`;

      try {
        const resp = await withTimeout(
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction: AGENT_SYSTEM_PROMPT,
              responseMimeType: 'application/json',
              responseSchema: AGENT_DECISION_SCHEMA,
              temperature: 0.2
            }
          }),
          6000
        );

        const parsed = extractJson(resp.text);
        if (!parsed) {
          rejectedBy = 'schema_invalid';
          fallbackReason = 'schema_invalid';
          logAiCall({ kind: 'agent', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: false, rejectedBy });
          continue;
        }

        const check = runAgentGuardrails({ draft: parsed, state, history, eligible });
        if (check.copyFailed) {
          const failedCheck = check.checks.find((c) => !c.passed);
          rejectedBy = `guardrail:${failedCheck?.name || 'copy'}`;
          fallbackReason = rejectedBy;
          logAiCall({ kind: 'agent', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: true, rejectedBy, detail: check.reason });
          continue;
        }

        draft = parsed;
        src = attempt === 1 ? 'gemini' : 'gemini_regenerated';
        fallbackReason = null;
        logAiCall({ kind: 'agent', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: true, rejectedBy: null });
        break;
      } catch (err) {
        const info = classifyError(err);
        httpStatus = info.httpStatus;
        rejectedBy = info.code;
        fallbackReason = info.code;
        logAiCall({ kind: 'agent', attempt, model, latencyMs: Date.now() - t0, httpStatus, parsedJson: false, rejectedBy, error: err.message });
        if (info.code === 'gemini_auth_invalid' || info.code === 'gemini_model_not_found' || info.code === 'gemini_timeout') {
          break;
        }
      }
    }
  }

  let guardResult = draft ? runAgentGuardrails({ draft, state, history, eligible }) : null;

  if (!guardResult || guardResult.copyFailed) {
    src = 'template';
    const templateDraft = buildTemplateNudge(eligible[0], state);
    guardResult = runAgentGuardrails({ draft: templateDraft, state, history, eligible });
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
      fallbackReason,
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
      fallbackReason,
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
    fallbackReason,
    durationMs
  };
}
