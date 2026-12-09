// State factory matching PRD Section 10.1 (v1.2 inference-first)

export function createInitialState() {
  return {
    days: 0,
    season: 'summer',
    profile: {
      city: 'Pune',
      items: {}, // { itemKey: true | false } — missing means unknown
      ownedDay: {}, // { itemKey: number }
      acs: 1,
      last: {}, // { itemKey: 'none'|'lt3'|'m6'|'gt12'|'never' }
      pets: false,
      kids: false,
      allergy: false,
      careAsked: false,
      deepOverdue: false,
      move: 'none', // 'none' | 'in' | 'out'
      moveDay: null,
      saved: false
    },
    healthy: {}, // { itemKey: day }
    passports: [],
    salonDays: [],
    ledger: [], // { type: 'nudge'|'ok'|'dismiss'|'booked', day, cat, track, trigger? }
    suppressed: [], // string[] of category names
    firstNudge: {}, // { categoryName: day }
    quickDone: false,
    quickOver: '',
    askDay: null,
    holdout: false,
    wouldHave: [],
    reminders: {}, // { passportId: boolean }
    agent: {
      status: 'idle',
      decision: null,
      trace: [],
      checks: [],
      src: 'rule'
    }
  };
}

export function createSampleState() {
  const s = createInitialState();
  s.days = 240;
  s.season = 'summer';
  s.profile.city = 'Pune';
  s.profile.items = { ac: true, geyser: true, ro: true, bathroom: true, sofa: true };
  s.profile.ownedDay = { ac: 0, geyser: 0, ro: 150, bathroom: 180, sofa: 90 };
  s.profile.acs = 1;
  s.profile.saved = true;
  s.passports = [
    {
      id: 'sample-ac-1',
      item: 'ac',
      name: 'AC service',
      jobDay: 0,
      done: ['Filters cleaned', 'Coils cleaned', 'Drain line flushed', 'Cooling checked'],
      watch: ['Cooling stays steady after 10 minutes', 'No water dripping from the indoor unit'],
      no: ['Gas refill', 'Part replacement'],
      src: 'sample',
      receipt: 'Foam-jet AC service, 1 split AC',
      note: 'Outdoor unit was dusty',
      nextDueText: 'Around February, before summer'
    },
    {
      id: 'sample-ro-1',
      item: 'ro',
      name: 'Water purifier service',
      jobDay: 100,
      done: ['Pre-filter cleaned', 'Sediment filter checked', 'Storage tank sanitised', 'TDS level tested'],
      watch: ['Water taste and flow stay steady', 'No slow drip from the tap or tubing'],
      no: ['RO membrane replacement', 'Pump replacement'],
      src: 'sample',
      receipt: 'RO water purifier routine service and TDS check',
      note: '',
      nextDueText: 'Around June'
    }
  ];
  s.reminders = { 'sample-ac-1': true, 'sample-ro-1': true };
  // Recent salon history (usual gap ~4 weeks, next visit not yet due on day 240)
  s.salonDays = [195, 225];
  return s;
}

// Scenario: Water purifier (RO) overdue after +45 days (AC already serviced recently)
export function createRoScenarioState() {
  const s = createInitialState();
  s.days = 225;
  s.season = 'monsoon';
  s.profile.city = 'Pune';
  s.profile.items = { ac: true, ro: true, chimney: true, washer: true };
  s.profile.ownedDay = { ac: 180, ro: 0, chimney: 180, washer: 180 };
  s.profile.acs = 1;
  s.profile.saved = true;
  s.passports = [
    {
      id: 'sample-ro-due',
      item: 'ro',
      name: 'Water purifier service',
      jobDay: 0, // 225 days ago (~7.5 months, 45 days past 180-day typical cadence)
      done: ['Pre-filter cleaned', 'Sediment filter checked', 'Storage tank sanitised', 'TDS level tested'],
      watch: ['Water taste and flow stay steady', 'No slow drip from the tap or tubing'],
      no: ['RO membrane replacement', 'Pump replacement'],
      src: 'sample',
      receipt: 'RO water purifier routine service and TDS check',
      note: 'Filter flow was slightly slow',
      nextDueText: 'Around July'
    },
    {
      id: 'sample-ac-recent',
      item: 'ac',
      name: 'AC service',
      jobDay: 180, // recently serviced (~1.5 months ago)
      done: ['Filters cleaned', 'Coils cleaned', 'Drain line flushed', 'Cooling checked'],
      watch: ['Cooling stays steady after 10 minutes', 'No water dripping from the indoor unit'],
      no: ['Gas refill', 'Part replacement'],
      src: 'sample',
      receipt: 'Foam-jet AC service, 1 split AC',
      note: '',
      nextDueText: 'Around March, before summer'
    }
  ];
  s.reminders = { 'sample-ro-due': true, 'sample-ac-recent': true };
  s.salonDays = [190, 218];
  return s;
}

// Scenario: Salon repeat visit due from customer's own booking gap (home appliances all on track)
export function createSalonScenarioState() {
  const s = createInitialState();
  s.days = 120;
  s.season = 'none';
  s.profile.city = 'Pune';
  s.profile.items = { ac: true, ro: true };
  s.profile.ownedDay = { ac: 90, ro: 90 };
  s.profile.acs = 1;
  s.profile.saved = true;
  s.passports = [
    {
      id: 'sample-ac-ok',
      item: 'ac',
      name: 'AC service',
      jobDay: 90,
      done: ['Filters cleaned', 'Coils cleaned', 'Drain line flushed', 'Cooling checked'],
      watch: ['Cooling stays steady after 10 minutes', 'No water dripping from the indoor unit'],
      no: ['Gas refill', 'Part replacement'],
      src: 'sample',
      receipt: 'Foam-jet AC service, 1 split AC',
      note: '',
      nextDueText: 'Around October'
    },
    {
      id: 'sample-ro-ok',
      item: 'ro',
      name: 'Water purifier service',
      jobDay: 90,
      done: ['Pre-filter cleaned', 'Sediment filter checked', 'Storage tank sanitised', 'TDS level tested'],
      watch: ['Water taste and flow stay steady', 'No slow drip from the tap or tubing'],
      no: ['RO membrane replacement', 'Pump replacement'],
      src: 'sample',
      receipt: 'RO water purifier routine service and TDS check',
      note: '',
      nextDueText: 'Around July'
    }
  ];
  s.reminders = { 'sample-ac-ok': true, 'sample-ro-ok': true };
  // Customer's own salon bookings: 60 days ago and 30 days ago (usual gap = ~4 weeks, now due!)
  s.salonDays = [60, 90];
  return s;
}

// Scenario: Short-cycle Bathroom cleaning reminder due
export function createBathroomScenarioState() {
  const s = createInitialState();
  s.days = 75;
  s.season = 'none';
  s.profile.city = 'Pune';
  s.profile.items = { bathroom: true, ac: true };
  s.profile.ownedDay = { bathroom: 0, ac: 50 };
  s.profile.saved = true;
  s.passports = [
    {
      id: 'sample-bath-due',
      item: 'bathroom',
      name: 'Bathroom cleaning',
      jobDay: 0, // 75 days ago (past 60-day short cycle)
      done: ['Tiles and grout scrubbed', 'Fittings descaled', 'WC sanitised', 'Exhaust and mirror wiped'],
      watch: ['Drains flow freely with no standing water', 'Fittings stay free of white scale'],
      no: ['Grouting repair', 'Tap or pipe replacement'],
      src: 'sample',
      receipt: 'Intense bathroom cleaning, 1 bathroom',
      note: '',
      nextDueText: 'Around March'
    },
    {
      id: 'sample-ac-fresh',
      item: 'ac',
      name: 'AC service',
      jobDay: 50,
      done: ['Filters cleaned', 'Coils cleaned', 'Drain line flushed', 'Cooling checked'],
      watch: ['Cooling stays steady after 10 minutes', 'No water dripping from the indoor unit'],
      no: ['Gas refill', 'Part replacement'],
      src: 'sample',
      receipt: 'Foam-jet AC service, 1 split AC',
      note: '',
      nextDueText: 'Around November'
    }
  ];
  s.reminders = { 'sample-bath-due': true, 'sample-ac-fresh': true };
  return s;
}

// Scenario: Deep clean done recently -> Pest control follow-on trigger
export function createFollowOnScenarioState() {
  const s = createInitialState();
  s.days = 14;
  s.season = 'monsoon';
  s.profile.city = 'Pune';
  s.profile.items = { deep: true, ac: true };
  s.profile.ownedDay = { deep: 0, ac: 0 };
  s.profile.saved = true;
  s.passports = [
    {
      id: 'sample-deep-done',
      item: 'deep',
      name: 'Deep cleaning',
      jobDay: 0, // 2 weeks ago -> within 30-day follow-on window for Pest control
      done: ['Floors scrubbed', 'Kitchen surfaces degreased', 'Bathrooms sanitised', 'Windows and fans wiped'],
      watch: ['Ventilate rooms well after cleaning', 'Check corners and balcony drains'],
      no: ['Painting or wall repair', 'Pest control treatment'],
      src: 'sample',
      receipt: 'Full home deep cleaning, 2 BHK furnished',
      note: '',
      nextDueText: 'Around March'
    }
  ];
  s.reminders = { 'sample-deep-done': true };
  return s;
}

// Scenario: Unanswered nudge from 6 to 8 weeks ago -> Reminder trigger
export function createReminderScenarioState() {
  const s = createInitialState();
  s.days = 240;
  s.season = 'summer';
  s.profile.city = 'Pune';
  s.profile.items = { ac: true, ro: true };
  s.profile.ownedDay = { ac: 0, ro: 180 };
  s.profile.saved = true;
  s.passports = [
    {
      id: 'sample-ac-rem',
      item: 'ac',
      name: 'AC service',
      jobDay: 0,
      done: ['Filters cleaned', 'Coils cleaned', 'Drain line flushed', 'Cooling checked'],
      watch: ['Cooling stays steady after 10 minutes', 'No water dripping from the indoor unit'],
      no: ['Gas refill', 'Part replacement'],
      src: 'sample',
      receipt: 'Foam-jet AC service, 1 split AC',
      note: '',
      nextDueText: 'Around February, before summer'
    }
  ];
  // First nudge was sent 50 days ago (about 7 weeks) and left unanswered -> triggers 'reminder'
  s.firstNudge = { 'AC service': 190 };
  s.ledger = [{ type: 'nudge', day: 190, cat: 'AC service', track: 'home', trigger: 'season' }];
  s.reminders = { 'sample-ac-rem': true };
  return s;
}
