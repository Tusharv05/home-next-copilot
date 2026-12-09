import { STD, CADENCE_BY_NAME, approxElapsedText } from './referenceData.js';
import { computeNextDueText } from './history.js';

// Deterministic template Passport (fallback on AI failure or grounding/wording gate fail)
export function buildTemplatePassport({ category, receipt, note, state, inputMode = 'typed' }) {
  const std = STD[category] || STD['AC service'];
  const jobDay = Number(state.days || 0);
  const nextDueText = computeNextDueText(state, category, jobDay);

  return {
    id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    item: std.item,
    name: category,
    jobDay,
    done: [...std.steps],
    watch: [...std.watch],
    no: [...std.not],
    src: 'template',
    receipt: receipt || std.sampleReceipt,
    note: (note || '').slice(0, 200),
    inputMode,
    nextDueText
  };
}

// Deterministic rule-based template Nudge (fallback on AI failure or 2x copy guardrail failure)
export function buildTemplateNudge(candidate, state) {
  const cat = candidate.category;
  const trigger = candidate.trigger;
  const rule = CADENCE_BY_NAME[cat];
  const track = candidate.track || rule?.track || 'home';

  // Salon neutral copy (FR-11)
  if (track === 'salon') {
    const gapWeeks = Math.max(2, Math.round((candidate.usual_gap_days || 28) / 7));
    return {
      action: 'nudge',
      category: cat,
      track: 'salon',
      trigger,
      title: 'Ready for your next salon visit?',
      body: `Based on your own past bookings, you usually visit about every ${gapWeeks} weeks. Would you like to book?`,
      reason: `Because your own salon bookings have a usual gap of about ${gapWeeks} weeks.`
    };
  }

  // Seasonal prior (owned, unknown date — FR-9)
  if (candidate.prior && candidate.seasonal_prior) {
    const seasonName = state.season === 'winter' ? 'Winter' : 'Summer';
    const itemWord = cat === 'AC service' ? 'air conditioner' : 'geyser';
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'season',
      title: `Planning a ${itemWord} service?`,
      body: `${seasonName} is close. Planning to get your ${itemWord} serviced before it hits?`,
      reason: `Because you let us know you have a ${itemWord} and ${seasonName.toLowerCase()} is approaching.`
    };
  }

  // Non-seasonal light check (owned, unknown date after ~3 weeks — FR-9)
  if (candidate.prior && !candidate.seasonal_prior) {
    const lower = cat.replace(/\s+(service|cleaning)$/i, '').toLowerCase();
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'interval',
      title: `A quick check on your ${lower}`,
      body: `Has your ${lower} been serviced in the last few months? If not, it may be a good time to book.`,
      reason: `Because you added your ${lower} to your home list and we have not logged a recent service yet.`
    };
  }

  // Life event (move-in / lease end)
  if (trigger === 'life_event') {
    const isMoveIn = state.profile?.move === 'in';
    return {
      action: 'nudge',
      category: 'Deep cleaning',
      track: 'home',
      trigger: 'life_event',
      title: isMoveIn ? 'Settling into your new place?' : 'Preparing for your move-out?',
      body: isMoveIn
        ? 'Would you like a full deep clean before unpacking everything?'
        : 'Would you like a deep clean before handing over the keys?',
      reason: isMoveIn
        ? 'Because you mentioned you recently moved in and a deep clean helps start fresh.'
        : 'Because you mentioned your lease is ending soon.'
    };
  }

  // Follow-on after Deep cleaning
  if (trigger === 'follow_on') {
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'follow_on',
      title: `Follow up with ${cat.toLowerCase()}?`,
      body: `Now that your deep cleaning is done, would you like to schedule ${cat.toLowerCase()} while everything is cleared?`,
      reason: `Because ${cat.toLowerCase()} pairs well right after a home deep clean.`
    };
  }

  // Reminder for unanswered nudge
  if (trigger === 'reminder') {
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'reminder',
      title: `Still thinking about ${cat.toLowerCase()}?`,
      body: `Just checking back on ${cat.toLowerCase()}. Would you like to book it now, or is everything fine?`,
      reason: `Because this ${cat.toLowerCase()} check-in from a while back is still open.`
    };
  }

  // Overdue or regular interval
  const elapsedPhrase =
    candidate.source === 'customer said never serviced'
      ? 'not been serviced yet'
      : candidate.days_since_service != null
        ? `last done ${approxElapsedText(candidate.days_since_service)}`
        : 'due around now';

  return {
    action: 'nudge',
    category: cat,
    track: 'home',
    trigger,
    title: `Time for ${cat.toLowerCase()}?`,
    body: `Your ${cat.toLowerCase()} was ${elapsedPhrase}. Would you like to schedule a visit?`,
    reason: `Because ${cat.toLowerCase()} is usually due every ${rule?.interval_text || 'few months'}, based on your home record.`
  };
}
