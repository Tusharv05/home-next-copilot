import express from 'express';
import {
  CADENCE,
  CADENCE_BY_NAME,
  STD,
  ITEMS,
  PILLS,
  SEASONS,
  CAP,
  TRIG,
  PASSPORT_SERVICES
} from '../engine/referenceData.js';
import {
  createInitialState,
  createSampleState,
  createRoScenarioState,
  createSalonScenarioState,
  createBathroomScenarioState,
  createFollowOnScenarioState,
  createReminderScenarioState
} from '../engine/state.js';
import {
  buildServiceHistory,
  getEligibleCandidates,
  getHoldMessage,
  getActiveOneTapQuestion,
  getLedgerStats
} from '../engine/history.js';
import { generatePassportWithAI, runHomeCareAgent } from '../ai/gemini.js';
import {
  loadSessionState,
  saveSessionState,
  recordPassportInPostgres,
  recordAgentRunInPostgres,
  isValidSessionId,
  getCachedAgentResult,
  setCachedAgentResult,
  clearSessionAgentCache
} from '../db/index.js';

export const apiRouter = express.Router();

// Separate per-purpose AI rate limits: 30/hr reminders, 15/hr Passports, 300/day per IP
const sessionReminderHits = new Map();
const sessionPassportHits = new Map();
const ipAiHits = new Map();
const SESSION_WINDOW_MS = 60 * 60 * 1000;
const IP_WINDOW_MS = 24 * 60 * 60 * 1000;

let rateLimits = {
  reminderHourly: Number(process.env.AI_REMINDER_HOURLY_LIMIT) || 30,
  passportHourly: Number(process.env.AI_PASSPORT_HOURLY_LIMIT) || 15,
  ipDaily: Number(process.env.AI_IP_DAILY_LIMIT) || 300
};

export function setRateLimitsForTest(overrides = {}) {
  rateLimits = { ...rateLimits, ...overrides };
}

export function getSessionAiUsage(sessionId) {
  const now = Date.now();
  const rem = (sessionReminderHits.get(sessionId) || []).filter((t) => now - t < SESSION_WINDOW_MS);
  const pp = (sessionPassportHits.get(sessionId) || []).filter((t) => now - t < SESSION_WINDOW_MS);
  sessionReminderHits.set(sessionId, rem);
  sessionPassportHits.set(sessionId, pp);
  return {
    remindersUsed: rem.length,
    remindersLimit: rateLimits.reminderHourly,
    passportsUsed: pp.length,
    passportsLimit: rateLimits.passportHourly
  };
}

export function resetSessionRateLimits(sessionId) {
  sessionReminderHits.delete(sessionId);
  sessionPassportHits.delete(sessionId);
}

function checkAiRateLimit(req, purpose = 'reminder') {
  const now = Date.now();
  const sid = req.sessionId;
  const ip = (req.headers['x-forwarded-for'] || req.ip || 'unknown').toString().split(',')[0].trim();

  const bucket = purpose === 'passport' ? sessionPassportHits : sessionReminderHits;
  const limit = purpose === 'passport' ? rateLimits.passportHourly : rateLimits.reminderHourly;

  const sArr = (bucket.get(sid) || []).filter((t) => now - t < SESSION_WINDOW_MS);
  const ipArr = (ipAiHits.get(ip) || []).filter((t) => now - t < IP_WINDOW_MS);

  if (sArr.length >= limit) {
    const oldest = sArr[0] || now;
    const resetMins = Math.max(1, Math.ceil((oldest + SESSION_WINDOW_MS - now) / 60000));
    return {
      allowed: false,
      reason: `AI limit reached for this session. Resets in about ${resetMins} minutes.`
    };
  }
  if (ipArr.length >= rateLimits.ipDaily) {
    const oldestIp = ipArr[0] || now;
    const resetMins = Math.max(1, Math.ceil((oldestIp + IP_WINDOW_MS - now) / 60000));
    return {
      allowed: false,
      reason: `AI limit reached for this session. Resets in about ${resetMins} minutes.`
    };
  }

  sArr.push(now);
  ipArr.push(now);
  bucket.set(sid, sArr);
  ipAiHits.set(ip, ipArr);
  return { allowed: true, reason: null };
}

function buildAgentCacheKey(sessionId, state, topEligible) {
  const monthBucket = Math.round(Number(state.days || 0) / 30);
  return `${sessionId}:${topEligible.category}:${topEligible.trigger}:${state.season}:${monthBucket}:${state.holdout ? 1 : 0}`;
}

// Middleware: require a valid UUID x-session-id on every route except /health
apiRouter.use((req, res, next) => {
  if (req.path === '/health') return next();
  const raw = (req.headers['x-session-id'] || '').toString().trim();
  if (!isValidSessionId(raw)) {
    return res.status(400).json({ error: 'Valid UUID x-session-id header is required.' });
  }
  req.sessionId = raw;
  next();
});

function getSessionKey(req) {
  return req.sessionId;
}

const SAMPLE_RECEIPTS = Object.fromEntries(
  Object.entries(STD).map(([k, v]) => [k, { sampleReceipt: v.sampleReceipt }])
);

// Trimmed public payload for /api/state (no traces, no DB mode/errors, no internal cadence/checklists)
function buildClientPayload(state, sessionId) {
  const history = buildServiceHistory(state);
  const ledgerStats = getLedgerStats(state);
  const holdMessage = getHoldMessage(state, history);
  const hasLiveNudge = Boolean(state.agent?.decision && state.agent.decision.action === 'nudge' && !state.holdout);
  const activeQuestion = getActiveOneTapQuestion(state, hasLiveNudge);
  const checks = state.agent?.checks || [];

  return {
    state: {
      days: state.days,
      season: state.season,
      profile: state.profile,
      passports: state.passports,
      salonDays: state.salonDays,
      reminders: state.reminders,
      holdout: state.holdout,
      agent: {
        status: state.agent?.status || 'idle',
        decision: state.agent?.decision || null,
        src: state.agent?.src || 'rule',
        fallbackReason: state.agent?.fallbackReason || null,
        cached: Boolean(state.agent?.cached),
        checksPassed: checks.filter((c) => c.passed).length,
        checksTotal: checks.length
      }
    },
    computed: {
      ledgerStats,
      holdMessage,
      activeQuestion
    },
    reference: {
      std: SAMPLE_RECEIPTS,
      items: ITEMS,
      pills: PILLS,
      seasons: SEASONS,
      trig: TRIG,
      passportServices: PASSPORT_SERVICES
    },
    aiUsage: sessionId ? getSessionAiUsage(sessionId) : null,
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
  };
}

// Reviewer-only payload (full traces, guardrail checks, holdout log; never leaks DB internals)
function buildReviewerPayload(state, sessionId) {
  return {
    ...buildClientPayload(state, sessionId),
    reviewer: {
      trace: state.agent?.trace || [],
      checks: state.agent?.checks || [],
      wouldHave: state.wouldHave || []
    }
  };
}

// Helper to run agent (with 24h per-session cache + per-purpose rate limit) and commit result to state
async function executeAndCommitAgent(req, sessionKey, state, triggerName, { forceFallback = false, fallbackReasonOverride = null } = {}) {
  const history = buildServiceHistory(state);
  const eligible = getEligibleCandidates(state, history);

  let result = null;
  let cacheHit = false;
  let rateBlocked = false;
  let cacheKey = null;

  if (eligible.length > 0 && !forceFallback) {
    cacheKey = buildAgentCacheKey(sessionKey, state, eligible[0]);
    const cached = await getCachedAgentResult(cacheKey);
    if (cached) {
      result = { ...cached, cached: true };
      cacheHit = true;
    }
  }

  let shouldWriteCache = false;
  if (!result) {
    let runForceFallback = forceFallback;
    let runFallbackReason = fallbackReasonOverride;
    if (eligible.length > 0 && !runForceFallback && req) {
      const rate = checkAiRateLimit(req, 'reminder');
      if (!rate.allowed) {
        runForceFallback = true;
        runFallbackReason = rate.reason;
        rateBlocked = true;
      }
    }

    result = await runHomeCareAgent(state, {
      triggerName,
      forceFallback: runForceFallback,
      fallbackReasonOverride: runFallbackReason
    });
    result.cached = false;

    // Cache successful Gemini decisions for 24 hours per session
    if (cacheKey && (result.src === 'gemini' || result.src === 'gemini_regenerated')) {
      shouldWriteCache = true;
    }
  }

  state.agent = {
    status: result.status,
    decision: result.decision,
    trace: result.trace,
    checks: result.checks,
    src: result.src,
    fallbackReason: result.fallbackReason || null,
    cached: cacheHit
  };

  if (result.holdoutLogged && result.holdoutDecision) {
    state.wouldHave = [
      {
        day: state.days,
        cat: result.holdoutDecision.category,
        track: result.holdoutDecision.track,
        trigger: result.holdoutDecision.trigger,
        title: result.holdoutDecision.title
      },
      ...(state.wouldHave || [])
    ].slice(0, 30);
  } else if (result.decision?.action === 'nudge') {
    const { category, track, trigger } = result.decision;
    const alreadyLoggedToday = (state.ledger || []).some(
      (e) => e.type === 'nudge' && e.day === state.days && e.cat === category && e.trigger === trigger
    );
    if (!alreadyLoggedToday) {
      state.ledger = [
        ...(state.ledger || []),
        { type: 'nudge', day: state.days, cat: category, track, trigger }
      ];
      if (state.firstNudge[category] == null) {
        state.firstNudge[category] = state.days;
      }
    }
  }

  const dbWrites = [saveSessionState(sessionKey, state)];
  if (shouldWriteCache && cacheKey) {
    dbWrites.push(setCachedAgentResult(cacheKey, sessionKey, result));
  }
  if (!cacheHit) {
    dbWrites.push(recordAgentRunInPostgres(sessionKey, triggerName, result, result.durationMs));
  }
  await Promise.all(dbWrites);
  return { state, rateBlocked, cacheHit };
}

// GET /api/health (minimal public health — no DB mode, errors, or internal details)
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
  });
});

// GET /api/state (trimmed phone UI payload)
apiRouter.get('/state', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: 'Unable to load state' });
  }
});

// GET /api/reviewer (full traces, guardrail checks, holdout log)
apiRouter.get('/reviewer', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    res.json(buildReviewerPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: 'Unable to load reviewer data' });
  }
});

// POST /api/passports — Create Home Passport via Gemini (separate 15/hr Passport limit + 200-char limits)
apiRouter.post('/passports', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { category, receipt = '', note = '', inputMode = 'typed', forceTemplate = false } = req.body || {};

    if (!category || !STD[category]) {
      return res.status(400).json({ error: 'Invalid home service category for Passport (Salon has no Passport).' });
    }
    if (String(receipt).length > 200) {
      return res.status(400).json({ error: 'Receipt line must be 200 characters or fewer.' });
    }
    if (String(note).length > 200) {
      return res.status(400).json({ error: 'Note must be 200 characters or fewer.' });
    }

    const rate = forceTemplate ? { allowed: true } : checkAiRateLimit(req, 'passport');
    const { passport, gateErrors, fallbackReason, aiUsed } = await generatePassportWithAI({
      category,
      receipt,
      note,
      inputMode,
      state,
      forceTemplate: forceTemplate || !rate.allowed
    });
    if (!rate.allowed) {
      passport.fallbackReason = rate.reason;
    }

    state.passports = [passport, ...(state.passports || [])];
    state.reminders = { ...(state.reminders || {}), [passport.id]: true };

    if (passport.item) {
      state.profile.items = { ...(state.profile.items || {}), [passport.item]: true };
      if (state.profile.ownedDay[passport.item] == null) {
        state.profile.ownedDay[passport.item] = state.days;
      }
      if (passport.item === 'deep') {
        state.profile.deepOverdue = false;
      }
    }

    await Promise.all([
      recordPassportInPostgres(key, passport),
      executeAndCommitAgent(req, key, state, 'passport_created', {
        forceFallback: !rate.allowed,
        fallbackReasonOverride: rate.allowed ? null : rate.reason
      })
    ]);

    const payload = {
      ...buildClientPayload(state, key),
      createdPassport: passport,
      gateErrors,
      fallbackReason: !rate.allowed ? rate.reason : fallbackReason,
      aiUsed
    };

    if (!rate.allowed) {
      return res.status(429).json({
        ...payload,
        error: 'AI rate limit reached; created a standard template Passport instead.'
      });
    }
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: 'Unable to create Passport' });
  }
});

// PATCH /api/passports/:id/reminder — Toggle reminder switch on a Passport
apiRouter.patch('/passports/:id/reminder', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { id } = req.params;
    const { enabled } = req.body || {};
    state.reminders = { ...(state.reminders || {}), [id]: Boolean(enabled) };
    await saveSessionState(key, state);
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/pills/toggle — One-tap appliance pill in Passport (no dates asked)
apiRouter.post('/pills/toggle', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { itemKey } = req.body || {};
    if (!itemKey) return res.status(400).json({ error: 'itemKey required' });

    const current = state.profile.items[itemKey];
    if (current === true) {
      delete state.profile.items[itemKey];
    } else {
      state.profile.items[itemKey] = true;
      state.profile.ownedDay[itemKey] = state.days;
      state.profile.saved = true;
      const catRule = CADENCE.find((c) => c.item === itemKey);
      if (catRule) {
        state.suppressed = (state.suppressed || []).filter((c) => c !== catRule.category);
      }
    }

    await executeAndCommitAgent(req, key, state, 'pill_tapped');
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/questions/answer — One-tap progressive profiling (in-season Yes/No, Anything overdue, Sofa care)
apiRouter.post('/questions/answer', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { type, itemKey, answer } = req.body || {};

    if (type === 'seasonal_yesno' && itemKey) {
      state.askDay = state.days;
      if (answer === 'yes') {
        state.profile.items[itemKey] = true;
        state.profile.ownedDay[itemKey] = state.days;
        state.profile.saved = true;
      } else if (answer === 'no') {
        state.profile.items[itemKey] = false;
      }
    } else if (type === 'overdue_quick') {
      state.quickDone = true;
      state.quickOver = answer || 'none';
      if (answer === 'ac') {
        state.profile.items.ac = true;
        state.profile.last.ac = 'gt12';
        state.profile.ownedDay.ac = state.days;
        state.profile.saved = true;
      } else if (answer === 'deep') {
        state.profile.deepOverdue = true;
        state.profile.saved = true;
      }
    } else if (type === 'sofa_care') {
      state.profile.careAsked = true;
      if (answer === 'yes') {
        state.profile.pets = true;
      }
    }

    await executeAndCommitAgent(req, key, state, 'question_answered');
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/nudge/feedback — "Yes, all fine", "Not relevant", or "Book again"
apiRouter.post('/nudge/feedback', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { action, category } = req.body || {};
    const rule = CADENCE_BY_NAME[category];
    const track = rule?.track || 'home';

    if (action === 'ok') {
      const itemKey = track === 'salon' ? 'salon' : rule?.item;
      if (itemKey) {
        state.healthy = { ...(state.healthy || {}), [itemKey]: state.days };
      }
      if (category === 'Deep cleaning') {
        state.profile.deepOverdue = false;
      }
      state.ledger = [...(state.ledger || []), { type: 'ok', day: state.days, cat: category, track }];
      state.agent.decision = { action: 'hold', reason: 'Logged as healthy; quiet period started.' };
    } else if (action === 'dismiss') {
      if (rule?.item) {
        state.profile.items[rule.item] = false;
      }
      if (!state.suppressed.includes(category)) {
        state.suppressed = [...state.suppressed, category];
      }
      state.ledger = [...(state.ledger || []), { type: 'dismiss', day: state.days, cat: category, track }];
      state.agent.decision = { action: 'hold', reason: 'Category muted via Not relevant.' };
    } else if (action === 'booked') {
      state.ledger = [...(state.ledger || []), { type: 'booked', day: state.days, cat: category, track }];
      const itemKey = track === 'salon' ? 'salon' : rule?.item;
      if (itemKey) {
        state.healthy = { ...(state.healthy || {}), [itemKey]: state.days };
      }
      if (track === 'salon') {
        state.salonDays = [...(state.salonDays || []), state.days].sort((a, b) => a - b);
      }
      state.agent.decision = { action: 'hold', reason: 'Booking confirmed.' };
    }

    await saveSessionState(key, state);
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/profile — Save optional extras from "Improve my reminders"
apiRouter.put('/profile', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const incoming = req.body || {};

    if (typeof incoming.city === 'string') state.profile.city = incoming.city.trim() || 'Pune';
    if (incoming.items && typeof incoming.items === 'object') {
      for (const [k, v] of Object.entries(incoming.items)) {
        if (v === true && state.profile.items[k] !== true) {
          state.profile.ownedDay[k] = state.days;
          const rule = CADENCE.find((c) => c.item === k);
          if (rule) state.suppressed = state.suppressed.filter((c) => c !== rule.category);
        }
        state.profile.items[k] = v;
      }
    }
    if (incoming.acs != null) state.profile.acs = Math.max(0, Math.min(10, Number(incoming.acs) || 0));
    if (incoming.last && typeof incoming.last === 'object') {
      state.profile.last = { ...state.profile.last, ...incoming.last };
    }
    if (incoming.pets != null) state.profile.pets = Boolean(incoming.pets);
    if (incoming.kids != null) state.profile.kids = Boolean(incoming.kids);
    if (incoming.allergy != null) state.profile.allergy = Boolean(incoming.allergy);
    if (incoming.deepOverdue != null) state.profile.deepOverdue = Boolean(incoming.deepOverdue);
    if (incoming.move && ['none', 'in', 'out'].includes(incoming.move)) {
      if (incoming.move !== state.profile.move) {
        state.profile.move = incoming.move;
        state.profile.moveDay = incoming.move === 'none' ? null : state.days;
      }
    }
    state.profile.saved = true;

    await executeAndCommitAgent(req, key, state, 'profile_updated');
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/salon — Log salon bookings (today, 4 weeks ago, or clear)
apiRouter.post('/salon', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { action } = req.body || {};

    if (action === 'clear') {
      state.salonDays = [];
    } else if (action === 'today') {
      state.salonDays = [...(state.salonDays || []), state.days].sort((a, b) => a - b);
    } else if (action === '4weeks') {
      state.salonDays = [...(state.salonDays || []), Math.max(0, state.days - 28)].sort((a, b) => a - b);
    }

    await executeAndCommitAgent(req, key, state, 'salon_logged');
    res.json(buildClientPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/agent/run — Manually run Home Care Agent (cached per session; rate-limited on miss)
apiRouter.post('/agent/run', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { rateBlocked } = await executeAndCommitAgent(req, key, state, 'manual');
    if (rateBlocked) {
      return res.status(429).json({
        ...buildReviewerPayload(state, key),
        error: 'AI limit reached for this session; using template decision.'
      });
    }
    res.json(buildReviewerPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: 'Unable to run agent' });
  }
});

// POST /api/reviewer — Reviewer demo controls (reset clears counters & cache; scenarios hit 24h cache)
apiRouter.post('/reviewer', async (req, res) => {
  try {
    const key = getSessionKey(req);
    let state = await loadSessionState(key);
    const { action, season, deltaDays, holdout } = req.body || {};

    if (action === 'reset') {
      state = createInitialState();
      resetSessionRateLimits(key);
      await clearSessionAgentCache(key);
      await saveSessionState(key, state);
      return res.json(buildReviewerPayload(state, key));
    }

    let runRes;
    if (action === 'sample') {
      state = createSampleState();
      runRes = await executeAndCommitAgent(req, key, state, 'sample_loaded');
    } else if (action === 'sample_ro') {
      state = createRoScenarioState();
      runRes = await executeAndCommitAgent(req, key, state, 'sample_ro_loaded');
    } else if (action === 'sample_salon') {
      state = createSalonScenarioState();
      runRes = await executeAndCommitAgent(req, key, state, 'sample_salon_loaded');
    } else if (action === 'sample_bathroom') {
      state = createBathroomScenarioState();
      runRes = await executeAndCommitAgent(req, key, state, 'sample_bathroom_loaded');
    } else if (action === 'sample_follow_on') {
      state = createFollowOnScenarioState();
      runRes = await executeAndCommitAgent(req, key, state, 'sample_follow_on_loaded');
    } else if (action === 'sample_reminder') {
      state = createReminderScenarioState();
      runRes = await executeAndCommitAgent(req, key, state, 'sample_reminder_loaded');
    } else if (action === 'season' && SEASONS[season]) {
      state.season = season;
      state.askDay = null;
      runRes = await executeAndCommitAgent(req, key, state, 'season_changed');
    } else if (action === 'advance' && Number(deltaDays) > 0) {
      state.days = Number(state.days || 0) + Number(deltaDays);
      runRes = await executeAndCommitAgent(req, key, state, 'time_advanced');
    } else if (action === 'holdout') {
      state.holdout = Boolean(holdout);
      runRes = await executeAndCommitAgent(req, key, state, 'holdout_toggled');
    } else {
      return res.status(400).json({ error: 'Unknown reviewer action' });
    }

    if (runRes?.rateBlocked) {
      return res.status(429).json({
        ...buildReviewerPayload(state, key),
        error: 'AI limit reached for this session; using template decision.'
      });
    }
    return res.json(buildReviewerPayload(state, key));
  } catch (err) {
    res.status(500).json({ error: 'Unable to apply reviewer action' });
  }
});
