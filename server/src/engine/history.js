import {
  CADENCE,
  CADENCE_BY_NAME,
  CADENCE_BY_ITEM,
  ADJACENCY,
  ITEMS,
  CAP,
  GUESS_TO_DAYS,
  monthFromOffset,
  computeDueMonth,
  formatDueWindow,
  computeSeasonAwareDue,
  displayName
} from './referenceData.js';

// Helper: compute median of sorted numbers
function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? Math.round((s[mid - 1] + s[mid]) / 2) : s[mid];
}

// Helper: determine if customer owns an item (inference-first FR-1)
export function getOwnership(state, itemKey) {
  if (!itemKey) return 'unknown';
  const explicit = state.profile?.items?.[itemKey];
  if (explicit === false) return 'no';
  if (explicit === true) return 'yes';
  const hasPassport = (state.passports || []).some((p) => p.item === itemKey);
  if (hasPassport) return 'yes';
  return 'unknown';
}

// Helper: effective typical days (accounts for sofa care with pets/kids/allergies)
export function getTypicalDays(state, categoryName) {
  const rule = CADENCE_BY_NAME[categoryName];
  if (!rule) return null;
  if (categoryName === 'Sofa or mattress cleaning') {
    const hasCare = Boolean(state.profile?.pets || state.profile?.kids || state.profile?.allergy);
    return hasCare ? rule.care_days : rule.typical_days;
  }
  return rule.typical_days;
}

// FR-2: Build unified service history (pure deterministic function)
export function buildServiceHistory(state) {
  const entries = [];
  const now = Number(state.days || 0);
  const season = state.season || 'none';
  const passports = state.passports || [];
  const healthy = state.healthy || {};
  const lastGuess = state.profile?.last || {};
  const ownedDay = state.profile?.ownedDay || {};

  // 1. Track latest passport per category
  const latestPassportByCat = {};
  for (const p of passports) {
    const prev = latestPassportByCat[p.name];
    if (!prev || p.jobDay > prev.jobDay) {
      latestPassportByCat[p.name] = p;
    }
  }

  // 2. Process all home periodic categories
  for (const rule of CADENCE) {
    if (rule.type === 'reactive' || rule.track === 'salon') continue;
    const cat = rule.category;
    const itemKey = rule.item;
    const typical = getTypicalDays(state, cat);
    const ownership = getOwnership(state, itemKey);

    // Special case: Deep cleaning overdue / life event doesn't require item pill
    if (cat === 'Deep cleaning') {
      // Life event: moved in (valid 30d) or lease ending (valid 45d)
      if (state.profile?.move && state.profile.move !== 'none' && state.profile.moveDay != null) {
        const age = now - state.profile.moveDay;
        const limit = state.profile.move === 'in' ? 30 : 45;
        if (age >= 0 && age <= limit) {
          const healthyDay = healthy['deep'];
          if (healthyDay == null || healthyDay < state.profile.moveDay) {
            entries.push({
              category: cat,
              item: 'deep',
              track: 'home',
              source: state.profile.move === 'in' ? 'life event (moved in)' : 'life event (lease ending)',
              days_since_service: age,
              due_in_days: 0,
              prior: false,
              trigger: 'life_event'
            });
            continue;
          }
        }
      }
      if (state.profile?.deepOverdue) {
        const healthyDay = healthy['deep'];
        if (healthyDay == null || now - healthyDay >= 60) {
          entries.push({
            category: cat,
            item: 'deep',
            track: 'home',
            source: 'customer said overdue',
            days_since_service: typical,
            due_in_days: -30,
            prior: false,
            trigger: 'overdue'
          });
          continue;
        }
      }
    }

    // Check passport or healthy baseline or guess or owned-prior
    const passport = latestPassportByCat[cat];
    const healthyDay = itemKey ? healthy[itemKey] : undefined;
    const guessKey = itemKey ? lastGuess[itemKey] : undefined;

    if (ownership === 'no') continue;

    // Determine most recent concrete anchor (passport vs healthy baseline)
    let anchorDay = null;
    let source = null;
    if (passport && (healthyDay == null || passport.jobDay >= healthyDay)) {
      anchorDay = passport.jobDay;
      source = 'passport (order receipt)';
    } else if (healthyDay != null) {
      anchorDay = healthyDay;
      source = 'customer said all fine';
    }

    if (anchorDay != null) {
      const elapsed = Math.max(0, now - anchorDay);
      const dueIn = typical - elapsed;
      let trigger = 'interval';
      if (dueIn <= 0) {
        trigger = 'overdue';
      } else if (
        (rule.season_hint !== 'any' && rule.season_hint === season && dueIn <= 60) ||
        (cat === 'Water purifier service' && season === 'monsoon' && dueIn <= 90)
      ) {
        trigger = 'season';
      }
      entries.push({
        category: cat,
        item: itemKey,
        track: 'home',
        source,
        days_since_service: elapsed,
        due_in_days: dueIn,
        prior: false,
        trigger
      });
      continue;
    }

    // Last-serviced guess (optional extras page)
    if (guessKey && guessKey !== 'none' && GUESS_TO_DAYS[guessKey] != null) {
      const approxDays = GUESS_TO_DAYS[guessKey] + Math.max(0, now - (ownedDay[itemKey] ?? 0));
      const dueIn = typical - approxDays;
      const isNever = guessKey === 'never';
      entries.push({
        category: cat,
        item: itemKey,
        track: 'home',
        source: isNever ? 'customer said never serviced' : 'customer said approximate',
        days_since_service: approxDays,
        due_in_days: isNever ? -60 : dueIn,
        prior: false,
        trigger: isNever || dueIn <= 0 ? 'overdue' : rule.season_hint === season ? 'season' : 'interval'
      });
      continue;
    }

    // FR-9: Owned item, unknown date (seasonal prior or non-seasonal light check after ~21 days)
    if (ownership === 'yes') {
      const sinceOwned = Math.max(0, now - (ownedDay[itemKey] ?? 0));
      const isMonsoonRo = cat === 'Water purifier service' && season === 'monsoon';
      if (rule.season_hint !== 'any' || isMonsoonRo) {
        // Seasonal item (AC in summer, Geyser in winter, RO in monsoon): eligible when season fits
        if (rule.season_hint === season || isMonsoonRo) {
          entries.push({
            category: cat,
            item: itemKey,
            track: 'home',
            source: 'customer said they own it with the date unknown (prior)',
            days_since_service: null,
            due_in_days: 0,
            prior: true,
            seasonal_prior: true,
            trigger: 'season'
          });
        }
      } else {
        // Non-seasonal item: light check after ~3 weeks (21 days)
        const delayLeft = Math.max(0, 21 - sinceOwned);
        entries.push({
          category: cat,
          item: itemKey,
          track: 'home',
          source: 'customer said they own it with the date unknown (prior)',
          days_since_service: null,
          due_in_days: delayLeft,
          prior: true,
          seasonal_prior: false,
          trigger: 'interval'
        });
      }
    }
  }

  // 3. Adjacency / Follow-on after Deep cleaning (within 30 days)
  const deepPassport = latestPassportByCat['Deep cleaning'];
  if (deepPassport) {
    const sinceDeep = now - deepPassport.jobDay;
    for (const adj of ADJACENCY) {
      if (adj.after_category === 'Deep cleaning' && sinceDeep >= 0 && sinceDeep <= adj.within_days) {
        for (const suggestCat of adj.suggest) {
          const suggestRule = CADENCE_BY_NAME[suggestCat];
          if (!suggestRule) continue;
          const own = getOwnership(state, suggestRule.item);
          if (own === 'no') continue;
          // Don't suggest follow-on if already serviced recently
          const existing = entries.find((e) => e.category === suggestCat);
          if (existing && !existing.prior && existing.days_since_service != null && existing.days_since_service < 45) {
            continue;
          }
          // Replace or add follow-on entry
          const idx = entries.findIndex((e) => e.category === suggestCat);
          const followEntry = {
            category: suggestCat,
            item: suggestRule.item,
            track: 'home',
            source: 'follow-on after deep cleaning',
            days_since_service: sinceDeep,
            due_in_days: 0,
            prior: false,
            trigger: 'follow_on'
          };
          if (idx >= 0) entries[idx] = followEntry;
          else entries.push(followEntry);
        }
      }
    }
  }

  // 4. FR-11: Salon track (customer's own bookings only, >= 2 bookings required)
  const salonDays = [...(state.salonDays || [])].sort((a, b) => a - b);
  if (salonDays.length >= 2) {
    const gaps = [];
    for (let i = 1; i < salonDays.length; i++) {
      const g = salonDays[i] - salonDays[i - 1];
      if (g > 0) gaps.push(g);
    }
    const usualGap = median(gaps);
    if (usualGap && usualGap > 0) {
      const lastSalon = salonDays[salonDays.length - 1];
      const healthySalon = healthy['salon'];
      const baseDay = healthySalon != null && healthySalon > lastSalon ? healthySalon : lastSalon;
      const elapsed = Math.max(0, now - baseDay);
      const dueIn = usualGap - elapsed;
      entries.push({
        category: 'Salon',
        item: null,
        track: 'salon',
        source: 'your own salon bookings',
        days_since_service: elapsed,
        due_in_days: dueIn,
        usual_gap_days: usualGap,
        prior: false,
        trigger: dueIn <= 0 ? 'overdue' : 'interval'
      });
    }
  }

  return entries;
}

// Compute rolling 90-day ledger stats (caps & quiet periods per track)
export function getLedgerStats(state) {
  const now = Number(state.days || 0);
  const ledger = state.ledger || [];
  const windowStart = now - CAP.windowDays;

  const recentNudges = ledger.filter((e) => e.type === 'nudge' && e.day >= windowStart && e.day <= now);
  const homeCount = recentNudges.filter((e) => e.track === 'home').length;
  const salonCount = recentNudges.filter((e) => e.track === 'salon').length;
  const totalCount = recentNudges.length;

  const quietLeft = { home: 0, salon: 0 };
  for (const track of ['home', 'salon']) {
    const feedbacks = ledger.filter(
      (e) => (e.type === 'ok' || e.type === 'dismiss') && e.track === track && e.day <= now
    );
    if (feedbacks.length) {
      const latest = Math.max(...feedbacks.map((f) => f.day));
      const rem = CAP.quietDays - (now - latest);
      if (rem > 0) quietLeft[track] = rem;
    }
  }

  return {
    homeCount,
    salonCount,
    totalCount,
    caps: { home: CAP.home, salon: CAP.salon, total: CAP.total },
    quietLeft,
    suppressed: state.suppressed || []
  };
}

// FR-4 & FR-8: Determine eligible candidates & assign reminder trigger if unanswered 45-60d
export function getEligibleCandidates(state, history = null) {
  const hist = history || buildServiceHistory(state);
  const now = Number(state.days || 0);
  const season = state.season || 'none';
  const suppressed = new Set(state.suppressed || []);
  const ledger = state.ledger || [];
  const firstNudge = state.firstNudge || {};

  const eligible = [];

  for (const entry of hist) {
    const rule = CADENCE_BY_NAME[entry.category];
    if (!rule || rule.type === 'reactive') continue;
    if (suppressed.has(entry.category)) continue;

    // Check if unanswered first nudge qualifies for a reminder (45 to 60 days later)
    let trigger = entry.trigger;
    const firstDay = firstNudge[entry.category];
    if (firstDay != null) {
      const sinceFirst = now - firstDay;
      const hadFeedback = ledger.some(
        (e) =>
          e.cat === entry.category &&
          (e.type === 'ok' || e.type === 'dismiss' || e.type === 'booked') &&
          e.day >= firstDay
      );
      const alreadyReminded = ledger.some(
        (e) => e.cat === entry.category && e.type === 'nudge' && e.trigger === 'reminder' && e.day >= firstDay
      );
      if (!hadFeedback && !alreadyReminded && sinceFirst >= 45 && sinceFirst <= 65) {
        trigger = 'reminder';
      }
    }

    // Window check
    const isSalon = entry.track === 'salon';
    const windowOpen = isSalon
      ? entry.due_in_days <= 7
      : entry.prior && !entry.seasonal_prior
        ? entry.due_in_days <= 0 // 21-day light check delay elapsed
        : entry.due_in_days <= 60;

    if (!windowOpen) continue;

    // Season check for seasonal categories (FR-4: season MUST fit unless life_event or follow_on)
    if (
      rule.season_hint !== 'any' &&
      trigger !== 'life_event' &&
      trigger !== 'follow_on'
    ) {
      if (rule.season_hint !== season) continue;
    }

    eligible.push({
      ...entry,
      trigger
    });
  }

  // Priority order: life_event > follow_on > reminder > home overdue > season > salon overdue > interval
  // Ensures in-season home services (e.g. AC in pre-summer) are never crowded out by Salon
  const getPriority = (e) => {
    if (e.trigger === 'life_event') return 1;
    if (e.trigger === 'follow_on') return 2;
    if (e.trigger === 'reminder') return 3;
    if (e.trigger === 'overdue' && e.track !== 'salon') return 4;
    if (e.trigger === 'season') return 5;
    if (e.trigger === 'overdue' && e.track === 'salon') return 6;
    return 7;
  };
  eligible.sort((a, b) => {
    const pa = getPriority(a);
    const pb = getPriority(b);
    if (pa !== pb) return pa - pb;
    return (a.due_in_days ?? 999) - (b.due_in_days ?? 999);
  });

  return eligible;
}

// Hold state plain-language message (PRD Section 6: names next item and a month, NO day counts)
export function getHoldMessage(state, history = null) {
  const hist = history || buildServiceHistory(state);
  const suppressed = new Set(state.suppressed || []);
  const upcoming = hist
    .filter((e) => !suppressed.has(e.category) && e.due_in_days != null && e.due_in_days > 0)
    .sort((a, b) => a.due_in_days - b.due_in_days);

  if (upcoming.length > 0) {
    const next = upcoming[0];
    const month = monthFromOffset(state.season, state.days, next.due_in_days);
    return `Nothing is due yet. Next up: ${displayName(next.category)}, around ${month}.`;
  }
  return 'Nothing is due right now. We will let you know when something is.';
}

// FR-10: One-tap progressive profiling question (never shown while a live nudge card is showing)
export function getActiveOneTapQuestion(state, hasLiveNudge) {
  if (hasLiveNudge) return null;
  const now = Number(state.days || 0);

  // 1. After first Passport: "Anything overdue?" (skippable)
  if ((state.passports || []).length >= 1 && !state.quickDone) {
    return {
      id: 'anything_overdue',
      type: 'overdue_quick',
      title: 'Anything overdue at home?',
      subtitle: 'One tap helps us time your next reminder. Skip if all looks fine.',
      options: [
        { key: 'ac', label: 'AC service' },
        { key: 'deep', label: 'Deep clean' },
        { key: 'none', label: 'Nothing right now' }
      ]
    };
  }

  // 2. In-season Yes/No for seasonal item with unknown ownership (at most once every 14 days)
  const canAskSeasonal = state.askDay == null || now - state.askDay >= 14;
  if (canAskSeasonal) {
    if (state.season === 'summer' && getOwnership(state, 'ac') === 'unknown') {
      return {
        id: 'seasonal_ac',
        type: 'seasonal_yesno',
        itemKey: 'ac',
        title: 'Summer is near. Do you have an air conditioner?',
        subtitle: 'One tap so we only remind you about what you actually have.'
      };
    }
    if (state.season === 'monsoon' && getOwnership(state, 'ro') === 'unknown') {
      return {
        id: 'seasonal_ro',
        type: 'seasonal_yesno',
        itemKey: 'ro',
        title: 'Monsoon is near. Do you have a water purifier at home?',
        subtitle: 'One tap so we only remind you about what you actually have.'
      };
    }
    if (state.season === 'winter' && getOwnership(state, 'geyser') === 'unknown') {
      return {
        id: 'seasonal_geyser',
        type: 'seasonal_yesno',
        itemKey: 'geyser',
        title: 'Winter is near. Do you have a geyser at home?',
        subtitle: 'One tap so we only remind you about what you actually have.'
      };
    }
  }

  return null;
}

// Compute estimated next-due month text for a Passport (deterministic, season-aware, fed by clock + season)
export function computeNextDueText(state, categoryName, jobDay, usage = 'light') {
  const rule = CADENCE_BY_NAME[categoryName];
  if (!rule || !rule.typical_days) return 'In about 6 months';
  const typical = getTypicalDays(state, categoryName);
  const serviceMonth = computeDueMonth(state.season, jobDay, 0);
  const intervalMonths = Math.max(1, Math.round(typical / 30));
  return computeSeasonAwareDue({
    category: categoryName,
    serviceMonth,
    intervalMonths: categoryName === 'AC service' ? undefined : intervalMonths,
    usage
  }).label;
}
