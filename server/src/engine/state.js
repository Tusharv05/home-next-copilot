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
  s.profile.items = { ac: true, ro: true, bathroom: true, sofa: true };
  s.profile.ownedDay = { ac: 0, ro: 150, bathroom: 180, sofa: 90 };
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
      nextDueText: 'Around November, before summer'
    },
    {
      id: 'sample-ro-1',
      item: 'ro',
      name: 'Water purifier service',
      jobDay: 150,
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
      nextDueText: 'Around October, before summer'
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
