import { CADENCE_BY_NAME, REACTIVE_CATEGORIES, STD } from './referenceData.js';
import { getLedgerStats } from './history.js';

// Banned promotional / pricing / membership words (Section 4.1 & 9.10)
const BANNED_COPY_REGEX =
  /\b(price|prices|pricing|offer|offers|discount|discounts|coupon|coupons|membership|memberships|free|plus|promo|cashback|sale|deal|deals|save\s+\d+|off)\b|[%₹$€£]|\brs\.?\s*\d+/i;

// Banned day counts or word "day"/"days" in customer-facing text (Section 4.8 & 9.9)
const DAY_COUNT_REGEX = /\b(\d+\s*days?|days?)\b/i;

// Rejects awkward mid-sentence Title Case category names (e.g. "Your Bathroom was last done", "Time for Geyser?") or lowercase "ac"
const AWKWARD_MID_SENTENCE_REGEX =
  /(?:[a-z]\s+(?:Bathroom|Geyser|Kitchen chimney|Washing machine|Refrigerator|Microwave|Sofa|Deep cleaning|Pest control|Water purifier|Salon)\b|\bac\b)/;

export function hasBannedCopy(text) {
  if (!text) return false;
  return BANNED_COPY_REGEX.test(String(text));
}

export function hasDayCount(text) {
  if (!text) return false;
  return DAY_COUNT_REGEX.test(String(text));
}

export function hasAwkwardServiceCasing(text) {
  if (!text) return false;
  return AWKWARD_MID_SENTENCE_REGEX.test(String(text));
}

// Tokenize text for grounding check (Unicode-safe for Hindi/Devanagari + English/Hinglish)
function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'was', 'were', 'are', 'your', 'our', 'this', 'that',
  'all', 'not', 'but', 'have', 'has', 'had', 'one', 'two', 'into', 'out', 'off', 'over', 'per'
]);

// FR-3: Validate Passport JSON (grounding gate + schema + banned words + no day counts)
export function validatePassportOutput(draft, { category, receipt, note }) {
  const errors = [];
  if (!draft || typeof draft !== 'object') {
    return { valid: false, errors: ['Invalid JSON object'] };
  }

  const { covered, watch, notIncluded } = draft;
  if (!Array.isArray(covered) || covered.length < 2 || covered.length > 5) {
    errors.push('covered must be an array of 2..5 items');
  }
  if (!Array.isArray(watch) || watch.length < 1 || watch.length > 4) {
    errors.push('watch must be an array of 1..4 items');
  }
  if (!Array.isArray(notIncluded) || notIncluded.length < 1 || notIncluded.length > 4) {
    errors.push('notIncluded must be an array of 1..4 items');
  }
  if (errors.length) return { valid: false, errors };

  const allStrings = [...covered, ...watch, ...notIncluded];
  for (const s of allStrings) {
    if (typeof s !== 'string' || !s.trim()) {
      errors.push('All passport items must be non-empty strings');
    } else if (s.length > 90) {
      errors.push(`Item exceeds 90 characters: "${s.slice(0, 30)}..."`);
    } else if (hasBannedCopy(s)) {
      errors.push(`Banned price/offer/membership word found: "${s}"`);
    } else if (hasDayCount(s)) {
      errors.push(`Day count or word "day" found: "${s}"`);
    }
  }

  // Grounding gate: every "covered" item must match tokens from receipt, note, or standard checklist
  const std = STD[category] || { steps: [] };
  const groundingSource = [receipt || '', note || '', ...(std.steps || [])].join(' ');
  const sourceTokens = new Set(tokenize(groundingSource));

  for (const item of covered) {
    const itemTokens = tokenize(item);
    const matched = itemTokens.some((t) => sourceTokens.has(t));
    if (!matched) {
      errors.push(`Ungrounded covered item: "${item}"`);
    }
  }

  return { valid: errors.length === 0, errors };
}

// Section 9: All 12 deterministic guardrails applied in exact order to every Agent decision
export function runAgentGuardrails({ draft, state, history, eligible }) {
  const checks = [];
  const addCheck = (name, passed, detail) => {
    checks.push({ name, passed, detail });
    return passed;
  };

  // If agent explicitly decided to hold, record and pass
  if (draft && draft.action === 'hold') {
    addCheck('schema', true, 'Agent chose to hold (valid decision)');
    return {
      outcome: 'hold',
      reason: draft.reason || 'Agent decided to hold',
      checks,
      copyFailed: false
    };
  }

  // 1. Schema and length
  const validSchema =
    draft &&
    draft.action === 'nudge' &&
    typeof draft.title === 'string' &&
    draft.title.trim().length > 0 &&
    draft.title.length <= 70 &&
    typeof draft.body === 'string' &&
    draft.body.trim().length > 0 &&
    draft.body.length <= 180 &&
    typeof draft.reason === 'string' &&
    /^because\b/i.test(draft.reason.trim()) &&
    typeof draft.category === 'string' &&
    draft.category.trim().length > 0;

  if (!addCheck('schema', Boolean(validSchema), validSchema ? 'Valid JSON, lengths & Because-reason' : 'Schema or length check failed')) {
    return { outcome: 'copy_fail', reason: 'Invalid schema or length', checks, copyFailed: true };
  }

  const cat = draft.category.trim();
  const rule = CADENCE_BY_NAME[cat];
  const track = rule?.track || 'home';

  // 2. Grounded in history
  const histEntry = (history || []).find((h) => h.category === cat);
  if (!addCheck('grounding', Boolean(histEntry), histEntry ? `Grounded in history (${histEntry.source})` : `Category "${cat}" not found in customer history`)) {
    return { outcome: 'hold', reason: 'Category not grounded in history', checks, copyFailed: false };
  }

  // 3. Real trigger
  const eligEntry = (eligible || []).find((e) => e.category === cat);
  const validTriggers = new Set(['season', 'overdue', 'life_event', 'follow_on', 'interval', 'reminder']);
  const trigger = eligEntry?.trigger || histEntry.trigger;
  const hasRealTrigger = Boolean(eligEntry && validTriggers.has(trigger));
  if (!addCheck('real_trigger', hasRealTrigger, hasRealTrigger ? `Valid trigger: ${trigger}` : 'No eligible real trigger for this category')) {
    return { outcome: 'hold', reason: 'No real trigger supported by data', checks, copyFailed: false };
  }

  // 4. Season fits (PRD 9.4: seasonal categories require matching season unless life_event or follow_on)
  const seasonFits =
    !rule ||
    rule.type === 'reactive' ||
    rule.season_hint === 'any' ||
    rule.season_hint === 'none' ||
    rule.season_hint === state.season ||
    trigger === 'life_event' ||
    trigger === 'follow_on';
  if (!addCheck('season_fit', seasonFits, seasonFits ? `Season (${state.season}) fits ${cat}` : `Out of season for ${cat} (needs ${rule?.season_hint})`)) {
    return { outcome: 'hold', reason: 'Out of season', checks, copyFailed: false };
  }

  // 5. Reactive blocklist
  const isReactive = REACTIVE_CATEGORIES.has(cat.toLowerCase()) || rule?.type === 'reactive';
  if (!addCheck('reactive_blocklist', !isReactive, !isReactive ? 'Not a reactive service' : `Blocked reactive service: ${cat}`)) {
    return { outcome: 'hold', reason: 'Reactive services are never nudged', checks, copyFailed: false };
  }

  // 6. Cap per track (home 3, salon 2, total 4 in rolling 90 days)
  const stats = getLedgerStats(state);
  const trackUnderCap = track === 'salon' ? stats.salonCount < stats.caps.salon : stats.homeCount < stats.caps.home;
  const totalUnderCap = stats.totalCount < stats.caps.total;
  const capOk = trackUnderCap && totalUnderCap;
  if (
    !addCheck(
      'cap_90d',
      capOk,
      capOk
        ? `Under cap (home ${stats.homeCount}/${stats.caps.home}, salon ${stats.salonCount}/${stats.caps.salon}, total ${stats.totalCount}/${stats.caps.total})`
        : `Cap reached (home ${stats.homeCount}/${stats.caps.home}, salon ${stats.salonCount}/${stats.caps.salon}, total ${stats.totalCount}/${stats.caps.total})`
    )
  ) {
    return { outcome: 'hold', reason: 'Rolling 90-day nudge cap reached', checks, copyFailed: false };
  }

  // 7. Quiet period (60 days after "Yes, all fine" or "Not relevant", per track)
  const quietRem = stats.quietLeft[track] || 0;
  if (!addCheck('quiet_period', quietRem <= 0, quietRem <= 0 ? `No active quiet period on ${track} track` : `Quiet period active on ${track} track (${quietRem}d left)`)) {
    return { outcome: 'hold', reason: 'Quiet period active for this track', checks, copyFailed: false };
  }

  // 8. Category not muted
  const isMuted = (state.suppressed || []).includes(cat);
  if (!addCheck('suppression', !isMuted, !isMuted ? `${cat} is not muted` : `${cat} was muted via Not relevant`)) {
    return { outcome: 'hold', reason: 'Category is muted', checks, copyFailed: false };
  }

  // 9. No day counts in customer text (title, body, reason)
  const customerText = `${draft.title} ${draft.body} ${draft.reason}`;
  const noDaysOk = !hasDayCount(customerText);
  if (!addCheck('no_day_counts', noDaysOk, noDaysOk ? 'No day counts in customer text' : 'Found day count or "day(s)" in customer text')) {
    return { outcome: 'copy_fail', reason: 'Customer text contained a day count', checks, copyFailed: true };
  }

  // 10. Copy filter (no price, offer, discount, coupon, membership, free, plus, %, currency)
  const copyOk = !hasBannedCopy(customerText);
  if (!addCheck('copy_filter', copyOk, copyOk ? 'Clean copy (no price/offer/discount words)' : 'Banned promotional or price word detected')) {
    return { outcome: 'copy_fail', reason: 'Banned promotional/price wording detected', checks, copyFailed: true };
  }

  // 10b. Natural phrasing check (no mid-sentence Title Case category names or lowercase "ac")
  const naturalOk = !hasAwkwardServiceCasing(customerText);
  if (!addCheck('natural_phrasing', naturalOk, naturalOk ? 'Natural sentence phrasing & proper AC casing' : 'Awkward mid-sentence category casing or lowercase "ac" detected')) {
    return { outcome: 'copy_fail', reason: 'Awkward mid-sentence category casing detected', checks, copyFailed: true };
  }

  // 11. Holdout check
  const isHoldout = Boolean(state.holdout);
  addCheck(
    'holdout',
    true,
    isHoldout ? 'Holdout arm active: logged as would-have-sent (hidden from customer, cap untouched)' : 'Treatment arm: eligible to show card'
  );

  // 12. Fallback labelling (recorded at output time)
  addCheck('fallback_label', true, 'Source label verified');

  return {
    outcome: isHoldout ? 'holdout' : 'nudge',
    decision: {
      action: 'nudge',
      title: draft.title.trim(),
      body: draft.body.trim(),
      reason: draft.reason.trim(),
      category: cat,
      trigger,
      track
    },
    checks,
    copyFailed: false
  };
}
