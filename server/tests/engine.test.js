import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/engine/state.js';
import {
  buildServiceHistory,
  getEligibleCandidates,
  getHoldMessage,
  getActiveOneTapQuestion
} from '../src/engine/history.js';
import {
  validatePassportOutput,
  runAgentGuardrails,
  hasDayCount,
  hasBannedCopy
} from '../src/engine/guardrails.js';
import { buildTemplateNudge } from '../src/engine/templates.js';
import { PASSPORT_SERVICES } from '../src/engine/referenceData.js';

test('Phase 2: Reactive services are always blocked by guardrails', () => {
  const s = createInitialState();
  const res = runAgentGuardrails({
    draft: {
      action: 'nudge',
      title: 'Need an electrician?',
      body: 'Would you like to book an electrician?',
      reason: 'Because electrical checks are helpful.',
      category: 'Electrician'
    },
    state: s,
    history: [{ category: 'Electrician', track: 'home', trigger: 'interval', source: 'test' }],
    eligible: [{ category: 'Electrician', track: 'home', trigger: 'interval', source: 'test' }]
  });
  assert.equal(res.outcome, 'hold');
  assert.ok(res.checks.some((c) => c.name === 'reactive_blocklist' && !c.passed));
});

test('Phase 2: Rolling 90-day caps block home (3), salon (2), and total (4)', () => {
  const s = createInitialState();
  s.days = 100;
  s.profile.items.ro = true;
  s.profile.last.ro = 'gt12';
  s.ledger = [
    { type: 'nudge', day: 20, cat: 'AC service', track: 'home', trigger: 'season' },
    { type: 'nudge', day: 40, cat: 'Bathroom cleaning', track: 'home', trigger: 'interval' },
    { type: 'nudge', day: 60, cat: 'Deep cleaning', track: 'home', trigger: 'overdue' }
  ];
  const hist = buildServiceHistory(s);
  const elig = getEligibleCandidates(s, hist);
  const res = runAgentGuardrails({
    draft: buildTemplateNudge(elig[0], s),
    state: s,
    history: hist,
    eligible: elig
  });
  assert.equal(res.outcome, 'hold');
  assert.ok(res.checks.some((c) => c.name === 'cap_90d' && !c.passed));
});

test('Phase 2: 60-day quiet period per track blocks nudges on that track', () => {
  const s = createInitialState();
  s.days = 100;
  s.profile.items.ro = true;
  s.profile.last.ro = 'gt12';
  s.ledger = [{ type: 'ok', day: 70, cat: 'AC service', track: 'home' }];
  const hist = buildServiceHistory(s);
  const elig = getEligibleCandidates(s, hist);
  const res = runAgentGuardrails({
    draft: buildTemplateNudge(elig[0], s),
    state: s,
    history: hist,
    eligible: elig
  });
  assert.equal(res.outcome, 'hold');
  assert.ok(res.checks.some((c) => c.name === 'quiet_period' && !c.passed));
});

test('Phase 2: Copy filter & no-day-count guardrails catch violations', () => {
  assert.equal(hasBannedCopy('Get 20% off your AC service'), true);
  assert.equal(hasBannedCopy('Free membership included'), true);
  assert.equal(hasDayCount('Last serviced 90 days ago'), true);
  assert.equal(hasDayCount('Due in 14 days'), true);
  assert.equal(hasDayCount('Around November, about 6 months ago'), false);
});

test('Phase 3: Passport grounding gate rejects ungrounded covered items and banned words', () => {
  const ok = validatePassportOutput(
    {
      covered: ['Filters cleaned', 'Coils cleaned', 'Cooling checked'],
      watch: ['Cooling stays steady after 10 minutes'],
      notIncluded: ['Gas refill']
    },
    { category: 'AC service', receipt: 'Foam-jet AC service, 1 split AC', note: '' }
  );
  assert.equal(ok.valid, true);

  const ungrounded = validatePassportOutput(
    {
      covered: ['Filters cleaned', 'Solar panel polished'],
      watch: ['Cooling stays steady'],
      notIncluded: ['Gas refill']
    },
    { category: 'AC service', receipt: 'Foam-jet AC service, 1 split AC', note: '' }
  );
  assert.equal(ungrounded.valid, false);

  const banned = validatePassportOutput(
    {
      covered: ['Filters cleaned for ₹499'],
      watch: ['Watch for 7 days'],
      notIncluded: ['Gas refill']
    },
    { category: 'AC service', receipt: 'Foam-jet AC service', note: '' }
  );
  assert.equal(banned.valid, false);
});

test('Phase 6: Follow-on after deep clean & life event triggers', () => {
  const s = createInitialState();
  s.days = 10;
  s.passports = [{ id: 'p1', item: 'deep', name: 'Deep cleaning', jobDay: 0, done: [], watch: [], no: [], src: 'sample' }];
  const hist = buildServiceHistory(s);
  const elig = getEligibleCandidates(s, hist);
  assert.ok(elig.some((e) => e.trigger === 'follow_on' && (e.category === 'Pest control' || e.category === 'Kitchen chimney cleaning')));

  const s2 = createInitialState();
  s2.days = 5;
  s2.profile.move = 'in';
  s2.profile.moveDay = 0;
  const elig2 = getEligibleCandidates(s2);
  assert.ok(elig2.some((e) => e.category === 'Deep cleaning' && e.trigger === 'life_event'));

  // Life event expires after 30 days for move-in
  s2.days = 40;
  const eligExpired = getEligibleCandidates(s2);
  assert.ok(!eligExpired.some((e) => e.trigger === 'life_event'));
});

test('Phase 7: Low-effort learning — seasonal question, no-form start, non-seasonal light check delay', () => {
  const s = createInitialState();
  s.season = 'summer';
  const q1 = getActiveOneTapQuestion(s, false);
  assert.equal(q1?.id, 'seasonal_ac');

  // Answering No sets ownership false and never asks again
  s.profile.items.ac = false;
  s.askDay = s.days;
  const q2 = getActiveOneTapQuestion(s, false);
  assert.equal(q2, null);

  // Non-seasonal appliance pill with no date waits 21 days before light check
  s.profile.items.washer = true;
  s.profile.ownedDay.washer = 0;
  s.days = 5;
  assert.equal(getEligibleCandidates(s).some((e) => e.category === 'Washing machine service'), false);
  s.days = 25;
  const washerElig = getEligibleCandidates(s).find((e) => e.category === 'Washing machine service');
  assert.ok(washerElig && washerElig.prior === true);
});

test('Phase 8: Salon track needs >= 2 bookings, excluded from Passport list, independent cap', () => {
  assert.equal(PASSPORT_SERVICES.includes('Salon'), false);

  const s = createInitialState();
  s.days = 30;
  s.salonDays = [0];
  assert.equal(getEligibleCandidates(s).some((e) => e.category === 'Salon'), false);

  s.salonDays = [0, 28];
  s.days = 52; // 4 days before next due (within 1 week window)
  const salonElig = getEligibleCandidates(s).find((e) => e.category === 'Salon');
  assert.ok(salonElig && salonElig.track === 'salon' && salonElig.usual_gap_days === 28);
});

test('Phase 9: Holdout hides card & hold message contains no day counts', () => {
  const s = createInitialState();
  s.days = 240;
  s.season = 'summer';
  s.holdout = true;
  s.profile.items.ac = true;
  s.profile.ownedDay.ac = 0;
  const hist = buildServiceHistory(s);
  const elig = getEligibleCandidates(s, hist);
  const res = runAgentGuardrails({
    draft: buildTemplateNudge(elig[0], s),
    state: s,
    history: hist,
    eligible: elig
  });
  assert.equal(res.outcome, 'holdout');

  const holdMsg = getHoldMessage(s, hist);
  assert.equal(hasDayCount(holdMsg), false);
});
