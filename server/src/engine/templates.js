import { STD, CADENCE_BY_NAME, approxElapsedText, getServiceCopy } from './referenceData.js';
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

// Deterministic rule-based template Nudge (uses SERVICE_COPY table for natural phrasing across all 12 services)
export function buildTemplateNudge(candidate, state) {
  const cat = candidate.category;
  const copy = getServiceCopy(cat);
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
      title: `Time for ${copy.title}?`,
      body: `${copy.history} about ${gapWeeks} weeks ago. Would you like to book your next visit?`,
      reason: `Because your own salon bookings have a usual gap of about ${gapWeeks} weeks.`
    };
  }

  // Seasonal prior (owned, unknown date — FR-9)
  if (candidate.prior && candidate.seasonal_prior) {
    const seasonName =
      state.season === 'winter' ? 'Winter' : state.season === 'monsoon' ? 'Monsoon' : 'Summer';
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'season',
      title: `Planning ${copy.title}?`,
      body: `${seasonName} is close. Would you like to schedule ${copy.title} before it hits?`,
      reason: `Because ${copy.reason_phrase}, and ${seasonName.toLowerCase()} is approaching.`
    };
  }

  // Non-seasonal light check (owned, unknown date after ~3 weeks — FR-9)
  if (candidate.prior && !candidate.seasonal_prior) {
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'interval',
      title: `Time for ${copy.title}?`,
      body: `Has it been a few months since you last booked ${copy.title}? It may be a good time to schedule a visit.`,
      reason: `Because you added this to your home list and we have not logged a recent visit yet.`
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
        ? `Would you like ${copy.title} before unpacking everything?`
        : `Would you like ${copy.title} before handing over the keys?`,
      reason: isMoveIn
        ? `Because you mentioned you recently moved in and ${copy.title} helps start fresh.`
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
      title: `Follow up with ${copy.title}?`,
      body: `Now that your home has been deep cleaned, would you like to schedule ${copy.title} while everything is cleared?`,
      reason: `Because ${copy.title} pairs well right after a home deep clean.`
    };
  }

  // Reminder for unanswered nudge
  if (trigger === 'reminder') {
    return {
      action: 'nudge',
      category: cat,
      track: 'home',
      trigger: 'reminder',
      title: `Still thinking about ${copy.title}?`,
      body: `Just checking back about ${copy.title}. Would you like to book it now, or is everything fine?`,
      reason: `Because this check-in for ${copy.title} from a while back is still open.`
    };
  }

  // Overdue or regular interval
  const body =
    candidate.source === 'customer said never serviced'
      ? `You have not booked ${copy.title} yet. Would you like to schedule a visit?`
      : candidate.days_since_service != null
        ? `${copy.history} ${approxElapsedText(candidate.days_since_service)}. Would you like to schedule a visit?`
        : `It looks like a good time for ${copy.title}. Would you like to schedule a visit?`;

  return {
    action: 'nudge',
    category: cat,
    track: 'home',
    trigger,
    title: `Time for ${copy.title}?`,
    body,
    reason: `Because ${copy.reason_phrase}, based on your home record.`
  };
}
