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
  getDbStatus,
  isValidSessionId
} from '../db/index.js';

export const apiRouter = express.Router();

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

// Decorate raw state with computed views for the frontend
function buildClientPayload(state) {
  const history = buildServiceHistory(state);
  const eligible = getEligibleCandidates(state, history);
  const ledgerStats = getLedgerStats(state);
  const holdMessage = getHoldMessage(state, history);
  const hasLiveNudge = Boolean(state.agent?.decision && state.agent.decision.action === 'nudge' && !state.holdout);
  const activeQuestion = getActiveOneTapQuestion(state, hasLiveNudge);

  return {
    state,
    computed: {
      history,
      eligible,
      ledgerStats,
      holdMessage,
      activeQuestion
    },
    reference: {
      cadence: CADENCE,
      std: STD,
      items: ITEMS,
      pills: PILLS,
      seasons: SEASONS,
      cap: CAP,
      trig: TRIG,
      passportServices: PASSPORT_SERVICES
    },
    db: getDbStatus(),
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
  };
}

// Helper to run agent and commit result to state
async function executeAndCommitAgent(sessionKey, state, triggerName) {
  const result = await runHomeCareAgent(state, { triggerName });
  state.agent = {
    status: result.status,
    decision: result.decision,
    trace: result.trace,
    checks: result.checks,
    src: result.src,
    fallbackReason: result.fallbackReason || null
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
    // Avoid duplicating an identical nudge on the exact same simulated day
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

  await saveSessionState(sessionKey, state);
  await recordAgentRunInPostgres(sessionKey, triggerName, result, result.durationMs);
  return state;
}

// GET /api/health
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    db: getDbStatus(),
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  });
});

// GET /api/state
apiRouter.get('/state', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    res.json(buildClientPayload(state));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/passports — Create Home Passport via Gemini (with grounding gate + template fallback)
apiRouter.post('/passports', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    const { category, receipt, note, inputMode = 'typed', forceTemplate = false } = req.body || {};

    if (!category || !STD[category]) {
      return res.status(400).json({ error: 'Invalid home service category for Passport (Salon has no Passport).' });
    }

    const { passport, gateErrors, aiUsed } = await generatePassportWithAI({
      category,
      receipt,
      note,
      inputMode,
      state,
      forceTemplate
    });

    state.passports = [passport, ...(state.passports || [])];
    state.reminders = { ...(state.reminders || {}), [passport.id]: true };

    // Inference-first: creating a Passport infers ownership of that item
    if (passport.item) {
      state.profile.items = { ...(state.profile.items || {}), [passport.item]: true };
      if (state.profile.ownedDay[passport.item] == null) {
        state.profile.ownedDay[passport.item] = state.days;
      }
      // If deep cleaning done, clear deepOverdue
      if (passport.item === 'deep') {
        state.profile.deepOverdue = false;
      }
    }

    await recordPassportInPostgres(key, passport);
    await executeAndCommitAgent(key, state, 'passport_created');

    res.json({
      ...buildClientPayload(state),
      createdPassport: passport,
      gateErrors,
      aiUsed
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    res.json(buildClientPayload(state));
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
      // Unmute category if previously muted
      const catRule = CADENCE.find((c) => c.item === itemKey);
      if (catRule) {
        state.suppressed = (state.suppressed || []).filter((c) => c !== catRule.category);
      }
    }

    await executeAndCommitAgent(key, state, 'pill_tapped');
    res.json(buildClientPayload(state));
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

    await executeAndCommitAgent(key, state, 'question_answered');
    res.json(buildClientPayload(state));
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
      // "Yes, all fine" resets baseline to healthy as of today and starts 60-day quiet period for track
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
      // "Not relevant" records not owned, mutes category, starts quiet period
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
    res.json(buildClientPayload(state));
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

    await executeAndCommitAgent(key, state, 'profile_updated');
    res.json(buildClientPayload(state));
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

    await executeAndCommitAgent(key, state, 'salon_logged');
    res.json(buildClientPayload(state));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/agent/run — Manually run Home Care Agent
apiRouter.post('/agent/run', async (req, res) => {
  try {
    const key = getSessionKey(req);
    const state = await loadSessionState(key);
    await executeAndCommitAgent(key, state, 'manual');
    res.json(buildClientPayload(state));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reviewer — Reviewer demo controls (season, fast-forward, sample, holdout, reset)
apiRouter.post('/reviewer', async (req, res) => {
  try {
    const key = getSessionKey(req);
    let state = await loadSessionState(key);
    const { action, season, deltaDays, holdout } = req.body || {};

    if (action === 'reset') {
      state = createInitialState();
      await saveSessionState(key, state);
      return res.json(buildClientPayload(state));
    }

    if (action === 'sample') {
      state = createSampleState();
      await executeAndCommitAgent(key, state, 'sample_loaded');
      return res.json(buildClientPayload(state));
    }

    if (action === 'sample_ro') {
      state = createRoScenarioState();
      await executeAndCommitAgent(key, state, 'sample_ro_loaded');
      return res.json(buildClientPayload(state));
    }

    if (action === 'sample_salon') {
      state = createSalonScenarioState();
      await executeAndCommitAgent(key, state, 'sample_salon_loaded');
      return res.json(buildClientPayload(state));
    }

    if (action === 'sample_bathroom') {
      state = createBathroomScenarioState();
      await executeAndCommitAgent(key, state, 'sample_bathroom_loaded');
      return res.json(buildClientPayload(state));
    }

    if (action === 'sample_follow_on') {
      state = createFollowOnScenarioState();
      await executeAndCommitAgent(key, state, 'sample_follow_on_loaded');
      return res.json(buildClientPayload(state));
    }

    if (action === 'sample_reminder') {
      state = createReminderScenarioState();
      await executeAndCommitAgent(key, state, 'sample_reminder_loaded');
      return res.json(buildClientPayload(state));
    }

    if (action === 'season' && SEASONS[season]) {
      state.season = season;
      await executeAndCommitAgent(key, state, 'season_changed');
      return res.json(buildClientPayload(state));
    }

    if (action === 'advance' && Number(deltaDays) > 0) {
      state.days = Number(state.days || 0) + Number(deltaDays);
      await executeAndCommitAgent(key, state, 'time_advanced');
      return res.json(buildClientPayload(state));
    }

    if (action === 'holdout') {
      state.holdout = Boolean(holdout);
      await executeAndCommitAgent(key, state, 'holdout_toggled');
      return res.json(buildClientPayload(state));
    }

    res.status(400).json({ error: 'Unknown reviewer action' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
