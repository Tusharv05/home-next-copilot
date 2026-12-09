import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createInitialState,
  createBathroomScenarioState,
  createFollowOnScenarioState,
  createReminderScenarioState
} from '../src/engine/state.js';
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
  hasBannedCopy,
  hasAwkwardServiceCasing
} from '../src/engine/guardrails.js';
import { buildTemplateNudge } from '../src/engine/templates.js';
import {
  PASSPORT_SERVICES,
  DISPLAY_NAMES,
  SERVICE_COPY,
  MONTH_NAMES,
  displayName,
  formatDueWindow,
  computeSeasonAwareDue
} from '../src/engine/referenceData.js';
import { isValidSessionId } from '../src/db/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

test('Fix 2a: All 12 services render natural titles, past-tense bodies, and reasons (no awkward casing)', () => {
  const s = createInitialState();
  const renderedTitles = [];
  for (const cat of Object.keys(SERVICE_COPY)) {
    const nudge = buildTemplateNudge(
      {
        category: cat,
        track: cat === 'Salon' ? 'salon' : 'home',
        trigger: 'overdue',
        days_since_service: 90,
        usual_gap_days: 28,
        prior: false
      },
      s
    );
    renderedTitles.push(`${cat} => ${nudge.title}`);
    const full = `${nudge.title} | ${nudge.body} | ${nudge.reason}`;
    assert.ok(!full.includes('Bathroom was last done'), `Awkward bathroom copy in ${cat}: ${full}`);
    assert.ok(!/\bac\b/.test(full), `Lowercase "ac" in ${cat}: ${full}`);
    assert.equal(/\bdays?\b/i.test(full), false, `Day count in ${cat}: ${full}`);
    assert.equal(hasAwkwardServiceCasing(full), false, `Awkward mid-sentence casing in ${cat}: ${full}`);
  }
  console.log('12 rendered titles:\n' + renderedTitles.map((t) => '  - ' + t).join('\n'));

  // Confirm Bathroom wording specifically
  const bath = buildTemplateNudge(
    { category: 'Bathroom cleaning', track: 'home', trigger: 'overdue', days_since_service: 90, prior: false },
    s
  );
  assert.equal(bath.title, 'Time for a bathroom cleaning?');
  assert.ok(bath.body.startsWith('Your bathroom was last cleaned about 3 months ago.'));

  // Confirm guardrail rejects mid-sentence Title Case category name
  assert.equal(hasAwkwardServiceCasing('Your Bathroom was last done about 3 months ago.'), true);
  assert.equal(hasAwkwardServiceCasing('Time for ac service?'), true);
  assert.equal(hasAwkwardServiceCasing('Time for a bathroom cleaning?'), false);
});

test('Fix 2b & Fix 3: Season-aware due-date labels across all 12 months (AC light/heavy, Geyser, RO)', () => {
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const acLight = computeSeasonAwareDue({ category: 'AC service', serviceMonth: m, usage: 'light' });
    const acHeavy = computeSeasonAwareDue({ category: 'AC service', serviceMonth: m, usage: 'heavy' });
    rows.push(`${MONTH_NAMES[m - 1].padEnd(10)} | light: ${acLight.label.padEnd(30)} | heavy: ${acHeavy.label}`);

    // Never say "before summer" outside February (2) or March (3)
    for (const r of [acLight, acHeavy]) {
      if (r.month === 2 || r.month === 3) {
        assert.ok(r.label.endsWith(', before summer'), `AC due month ${r.month} should say before summer: ${r.label}`);
      } else {
        assert.ok(!r.label.includes('before summer'), `AC due month ${r.month} must NOT say before summer: ${r.label}`);
      }
      assert.equal(hasDayCount(r.label), false);
    }

    // Service in March must NOT return "Around September" or "Around December" — must snap to February before summer
    if (m === 3) {
      assert.equal(acLight.label, 'Around February, before summer');
      assert.equal(acHeavy.label, 'Around February, before summer');
    }

    // Geyser: "before winter" ONLY for Oct (10) or Nov (11)
    const geyser = computeSeasonAwareDue({ category: 'Geyser service', serviceMonth: m });
    if (geyser.month === 10 || geyser.month === 11) {
      assert.ok(geyser.label.endsWith(', before winter'), `Geyser month ${geyser.month}: ${geyser.label}`);
    } else {
      assert.ok(!geyser.label.includes('winter'), `Geyser month ${geyser.month}: ${geyser.label}`);
    }

    // RO water purifier: plain month only
    const ro = computeSeasonAwareDue({ category: 'Water purifier service', serviceMonth: m, intervalMonths: 6 });
    assert.ok(!ro.label.includes('summer') && !ro.label.includes('winter') && !ro.label.includes('monsoon'));
  }
  console.log('AC next-due table (months 1..12):\n' + rows.map((r) => '  ' + r).join('\n'));
});

test('Fix 2c: No customer-facing template or phone screen text matches /\\bdays?\\b/i', () => {
  const s = createInitialState();
  for (const cat of Object.keys(DISPLAY_NAMES)) {
    const n = buildTemplateNudge(
      { category: cat, track: cat === 'Salon' ? 'salon' : 'home', trigger: 'overdue', days_since_service: 200, usual_gap_days: 28, prior: false },
      s
    );
    assert.equal(/\bdays?\b/i.test(`${n.title} ${n.body} ${n.reason}`), false, `Found day/days in template for ${cat}`);
  }

  // Scan customer-facing React component files (excluding ReviewerPanel.jsx) for customer strings containing "day"/"days"
  const clientComponentsDir = path.join(__dirname, '../../client/src/components');
  const customerFiles = [
    'HomeScreen.jsx',
    'BookingsScreen.jsx',
    'PassportScreen.jsx',
    'MyHomeScreen.jsx',
    'ImproveRemindersScreen.jsx',
    'SearchScreen.jsx',
    'ServicesScreen.jsx',
    'MessageNotificationBanner.jsx'
  ];
  for (const file of customerFiles) {
    const src = fs.readFileSync(path.join(clientComponentsDir, file), 'utf8');
    // Extract JSX text nodes between > and < (ignoring comments and code identifiers)
    const jsxTexts = [...src.matchAll(/>([^<>{}]+)</g)].map((m) => m[1].trim()).filter(Boolean);
    for (const txt of jsxTexts) {
      assert.equal(/\bdays?\b/i.test(txt), false, `Customer-facing text in ${file} contains "day(s)": "${txt}"`);
    }
  }
});

test('Fix 3: Session ID validation accepts valid UUIDs and rejects non-UUIDs', () => {
  assert.equal(isValidSessionId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidSessionId('default_aarav'), false);
  assert.equal(isValidSessionId(''), false);
  assert.equal(isValidSessionId('../etc/passwd'), false);
});

test('Fix 4d: New scenarios (Bathroom, Deep-clean follow-on, 6-8 week Reminder) pass all guardrails', () => {
  const cases = [
    { name: 'Bathroom', state: createBathroomScenarioState(), expectedCat: 'Bathroom cleaning', expectedTrigger: 'overdue' },
    { name: 'Follow-on', state: createFollowOnScenarioState(), expectedCat: 'Pest control', expectedTrigger: 'follow_on' },
    { name: 'Reminder', state: createReminderScenarioState(), expectedCat: 'AC service', expectedTrigger: 'reminder' }
  ];
  for (const c of cases) {
    const hist = buildServiceHistory(c.state);
    const elig = getEligibleCandidates(c.state, hist);
    assert.ok(elig.length > 0, `${c.name} should have an eligible candidate`);
    assert.equal(elig[0].category, c.expectedCat, `${c.name} top category`);
    assert.equal(elig[0].trigger, c.expectedTrigger, `${c.name} trigger`);
    const draft = buildTemplateNudge(elig[0], c.state);
    const res = runAgentGuardrails({ draft, state: c.state, history: hist, eligible: elig });
    assert.equal(res.outcome, 'nudge', `${c.name} must pass all 12 guardrails`);
  }
});

test('Pre-winter covers Geyser service and never nudges AC service out of season', () => {
  const s = createInitialState();
  s.days = 360;
  s.season = 'winter';
  s.profile.items = { ac: true, geyser: true };
  s.profile.ownedDay = { ac: 0, geyser: 0 };
  s.passports = [{ id: 'p-ac', item: 'ac', name: 'AC service', jobDay: 0, done: [], watch: [], no: [], src: 'sample' }];
  const hist = buildServiceHistory(s);
  const elig = getEligibleCandidates(s, hist);
  assert.ok(elig.some((e) => e.category === 'Geyser service' && e.trigger === 'season'));
  assert.ok(!elig.some((e) => e.category === 'AC service'), 'AC service must not fire in Pre-winter');
});

test('Monsoon / Pre-monsoon covers Water purifier service and blocks AC and Geyser', () => {
  const s = createInitialState();
  s.days = 240;
  s.season = 'monsoon';
  s.profile.items = { ac: true, geyser: true, ro: true };
  s.profile.ownedDay = { ac: 0, geyser: 0, ro: 100 };
  s.passports = [
    { id: 'p-ac', item: 'ac', name: 'AC service', jobDay: 0, done: [], watch: [], no: [], src: 'sample' },
    { id: 'p-ro', item: 'ro', name: 'Water purifier service', jobDay: 100, done: [], watch: [], no: [], src: 'sample' }
  ];
  const hist = buildServiceHistory(s);
  const elig = getEligibleCandidates(s, hist);
  assert.equal(elig[0]?.category, 'Water purifier service');
  assert.equal(elig[0]?.trigger, 'season');
  assert.ok(!elig.some((e) => e.category === 'AC service'));
  assert.ok(!elig.some((e) => e.category === 'Geyser service'));
});
