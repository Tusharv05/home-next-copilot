// Reference data matching PRD v1.2 Section 11 & Data Architecture Part A

export const CADENCE = [
  {
    id: 'ac',
    category: 'AC service',
    type: 'periodic',
    typical_days: 270,
    interval_text: '6 to 12 months, before summer',
    season_hint: 'summer',
    item: 'ac',
    short_cycle: false,
    track: 'home',
    basis: 'Sourced (brand and provider guidance)'
  },
  {
    id: 'geyser',
    category: 'Geyser service',
    type: 'periodic',
    typical_days: 365,
    interval_text: 'yearly, before winter',
    season_hint: 'winter',
    item: 'geyser',
    short_cycle: false,
    track: 'home',
    basis: 'Mostly non-Indian sources'
  },
  {
    id: 'ro',
    category: 'Water purifier service',
    type: 'periodic',
    typical_days: 180,
    interval_text: '6 to 12 months',
    season_hint: 'any',
    item: 'ro',
    short_cycle: false,
    track: 'home',
    basis: 'Sourced (brand guidance)'
  },
  {
    id: 'chimney',
    category: 'Kitchen chimney cleaning',
    type: 'periodic',
    typical_days: 120,
    interval_text: '3 to 6 months',
    season_hint: 'any',
    item: 'chimney',
    short_cycle: true,
    track: 'home',
    basis: 'Sourced (brand guidance)'
  },
  {
    id: 'washer',
    category: 'Washing machine service',
    type: 'periodic',
    typical_days: 120,
    interval_text: '3 to 6 months',
    season_hint: 'any',
    item: 'washer',
    short_cycle: true,
    track: 'home',
    basis: 'Sourced (brand guidance)'
  },
  {
    id: 'fridge',
    category: 'Refrigerator service',
    type: 'periodic',
    typical_days: 120,
    interval_text: '3 to 6 months',
    season_hint: 'any',
    item: 'fridge',
    short_cycle: true,
    track: 'home',
    basis: 'Sourced (provider FAQ and appliance brand guidance)'
  },
  {
    id: 'microwave',
    category: 'Microwave service',
    type: 'periodic',
    typical_days: 365,
    interval_text: 'about once a year',
    season_hint: 'any',
    item: 'microwave',
    short_cycle: false,
    track: 'home',
    basis: 'Estimate (yearly tune-up)'
  },
  {
    id: 'sofa',
    category: 'Sofa or mattress cleaning',
    type: 'periodic',
    typical_days: 180,
    care_days: 105, // 3 to 4 months with pets, children or allergies
    interval_text: '6 to 12 months (3 to 4 with pets, children or allergies)',
    season_hint: 'any',
    item: 'sofa',
    short_cycle: false,
    track: 'home',
    basis: 'Sourced (cleaning services, home media)'
  },
  {
    id: 'bathroom',
    category: 'Bathroom cleaning',
    type: 'periodic',
    typical_days: 60,
    interval_text: '1 to 3 months',
    season_hint: 'any',
    item: 'bathroom',
    short_cycle: true,
    track: 'home',
    basis: 'Partly sourced; professional-visit interval is an estimate'
  },
  {
    id: 'deep',
    category: 'Deep cleaning',
    type: 'periodic',
    typical_days: 270,
    interval_text: '6 to 12 months',
    season_hint: 'any',
    item: 'deep',
    short_cycle: false,
    track: 'home',
    basis: 'Estimate, not sourced'
  },
  {
    id: 'pest',
    category: 'Pest control',
    type: 'periodic',
    typical_days: 120,
    interval_text: '3 to 6 months',
    season_hint: 'monsoon',
    item: 'pest',
    short_cycle: true,
    track: 'home',
    basis: 'Provider guidance'
  },
  {
    id: 'salon',
    category: 'Salon',
    type: 'periodic',
    typical_days: null,
    interval_text: 'your own usual gap',
    season_hint: 'any',
    item: null,
    short_cycle: true,
    track: 'salon',
    uses_customer_history: true,
    basis: 'Own history only; no external interval verified'
  },
  // Reactive services — NEVER nudged (Section 4.5)
  {
    id: 'electrician',
    category: 'Electrician',
    type: 'reactive',
    typical_days: null,
    interval_text: 'reactive',
    season_hint: 'none',
    item: null,
    short_cycle: false,
    track: 'home',
    basis: 'Never nudged'
  },
  {
    id: 'plumber',
    category: 'Plumber',
    type: 'reactive',
    typical_days: null,
    interval_text: 'reactive',
    season_hint: 'none',
    item: null,
    short_cycle: false,
    track: 'home',
    basis: 'Never nudged'
  },
  {
    id: 'carpenter',
    category: 'Carpenter',
    type: 'reactive',
    typical_days: null,
    interval_text: 'reactive',
    season_hint: 'none',
    item: null,
    short_cycle: false,
    track: 'home',
    basis: 'Never nudged'
  }
];

export const CADENCE_BY_NAME = Object.fromEntries(CADENCE.map((c) => [c.category, c]));
export const CADENCE_BY_ITEM = Object.fromEntries(CADENCE.filter((c) => c.item).map((c) => [c.item, c]));
export const REACTIVE_CATEGORIES = new Set(
  CADENCE.filter((c) => c.type === 'reactive').map((c) => c.category.toLowerCase())
);

export const ADJACENCY = [
  {
    after_id: 'deep',
    after_category: 'Deep cleaning',
    suggest_ids: ['pest', 'chimney'],
    suggest: ['Pest control', 'Kitchen chimney cleaning'],
    within_days: 30
  }
];

// Standard package checklists per home service (Salon intentionally excluded per FR-11)
export const STD = {
  'AC service': {
    item: 'ac',
    sampleReceipt: 'Foam-jet AC service, 1 split AC',
    steps: ['Filters cleaned', 'Coils cleaned', 'Drain line flushed', 'Cooling checked'],
    watch: ['Cooling stays steady after 10 minutes', 'No water dripping from the indoor unit'],
    not: ['Gas refill', 'Part replacement']
  },
  'Geyser service': {
    item: 'geyser',
    sampleReceipt: 'Storage geyser descaling and safety check, 15L',
    steps: ['Tank descaled', 'Heating element inspected', 'Thermostat checked', 'Safety valve tested'],
    watch: ['Water heats up within the usual time', 'No dampness near pipe joints'],
    not: ['Element replacement', 'New plumbing line']
  },
  'Water purifier service': {
    item: 'ro',
    sampleReceipt: 'RO water purifier routine service and TDS check',
    steps: ['Pre-filter cleaned', 'Sediment filter checked', 'Storage tank sanitised', 'TDS level tested'],
    watch: ['Water taste and flow stay steady', 'No slow drip from the tap or tubing'],
    not: ['RO membrane replacement', 'Pump replacement']
  },
  'Kitchen chimney cleaning': {
    item: 'chimney',
    sampleReceipt: 'Wall-mounted chimney deep degreasing service',
    steps: ['Baffle filters degreased', 'Oil collector cleaned', 'Outer hood wiped', 'Suction checked'],
    watch: ['Suction feels even while cooking', 'No unusual vibration on high speed'],
    not: ['Motor repair', 'Duct pipe replacement']
  },
  'Washing machine service': {
    item: 'washer',
    sampleReceipt: 'Front-load washing machine drum descaling and check',
    steps: ['Drum descaled', 'Lint filter cleaned', 'Inlet mesh rinsed', 'Spin cycle checked'],
    watch: ['No damp odour after a wash cycle', 'Drainage finishes cleanly without error'],
    not: ['Drum bearing repair', 'PCB replacement']
  },
  'Refrigerator service': {
    item: 'fridge',
    sampleReceipt: 'Double-door refrigerator coil cleaning and cooling check',
    steps: ['Condenser coils dusted', 'Door gasket inspected', 'Drain tray cleaned', 'Cooling checked'],
    watch: ['Door seals shut evenly all around', 'No frost build-up on the back wall'],
    not: ['Compressor replacement', 'Gas charging']
  },
  'Microwave service': {
    item: 'microwave',
    sampleReceipt: 'Convection microwave interior clean and heating check',
    steps: ['Cavity degreased', 'Turntable ring checked', 'Door latch inspected', 'Heating tested'],
    watch: ['Food heats evenly in a short test', 'Door closes cleanly with no rattle'],
    not: ['Magnetron replacement', 'Touch panel repair']
  },
  'Sofa or mattress cleaning': {
    item: 'sofa',
    sampleReceipt: '3-seater fabric sofa wet vacuum and shampooing',
    steps: ['Dry vacuumed', 'Fabric shampooed', 'Moisture extracted', 'Cushions brushed'],
    watch: ['Fabric dries evenly within several hours', 'No musty smell once dry'],
    not: ['Fabric repair', 'Leather restoration']
  },
  'Bathroom cleaning': {
    item: 'bathroom',
    sampleReceipt: 'Intense bathroom cleaning, 1 bathroom',
    steps: ['Tiles and grout scrubbed', 'Fittings descaled', 'WC sanitised', 'Exhaust and mirror wiped'],
    watch: ['Drains flow freely with no standing water', 'Fittings stay free of white scale'],
    not: ['Grouting repair', 'Tap or pipe replacement']
  },
  'Deep cleaning': {
    item: 'deep',
    sampleReceipt: 'Full home deep cleaning, 2 BHK furnished',
    steps: ['Floors scrubbed', 'Kitchen surfaces degreased', 'Bathrooms sanitised', 'Windows and fans wiped'],
    watch: ['Ventilate rooms well after cleaning', 'Check corners and balcony drains'],
    not: ['Painting or wall repair', 'Pest control treatment']
  },
  'Pest control': {
    item: 'pest',
    sampleReceipt: 'General cockroach and ant gel treatment, 2 BHK',
    steps: ['Kitchen hinges treated', 'Drain points sprayed', 'Gel bait placed in cabinets', 'Entry gaps checked'],
    watch: ['Avoid wiping gel spots for a week', 'Activity usually settles within two weeks'],
    not: ['Termite drilling', 'Bed bug heat treatment']
  }
};

export const PASSPORT_SERVICES = Object.keys(STD);

export const ITEMS = [
  { key: 'ac', label: 'AC', category: 'AC service', seasonal: 'summer' },
  { key: 'geyser', label: 'Geyser', category: 'Geyser service', seasonal: 'winter' },
  { key: 'ro', label: 'Water purifier', category: 'Water purifier service', seasonal: null },
  { key: 'chimney', label: 'Kitchen chimney', category: 'Kitchen chimney cleaning', seasonal: null },
  { key: 'washer', label: 'Washing machine', category: 'Washing machine service', seasonal: null },
  { key: 'fridge', label: 'Refrigerator', category: 'Refrigerator service', seasonal: null },
  { key: 'microwave', label: 'Microwave', category: 'Microwave service', seasonal: null },
  { key: 'sofa', label: 'Sofa or mattress', category: 'Sofa or mattress cleaning', seasonal: null },
  { key: 'bathroom', label: 'Bathrooms', category: 'Bathroom cleaning', seasonal: null }
];

export const PILLS = [
  { key: 'ac', label: 'AC', category: 'AC service' },
  { key: 'ro', label: 'RO Purifier', category: 'Water purifier service' },
  { key: 'geyser', label: 'Geyser', category: 'Geyser service' },
  { key: 'chimney', label: 'Chimney', category: 'Kitchen chimney cleaning' },
  { key: 'washer', label: 'Washing Machine', category: 'Washing machine service' },
  { key: 'fridge', label: 'Refrigerator', category: 'Refrigerator service' },
  { key: 'microwave', label: 'Microwave', category: 'Microwave service' }
];

export const SEASONS = {
  summer: { key: 'summer', label: 'Pre-summer', monthIndex: 2, monthName: 'March' },
  monsoon: { key: 'monsoon', label: 'Monsoon', monthIndex: 5, monthName: 'June' },
  winter: { key: 'winter', label: 'Pre-winter', monthIndex: 9, monthName: 'October' },
  none: { key: 'none', label: 'Neutral', monthIndex: 0, monthName: 'January' }
};

export const CAP = {
  home: 3,
  salon: 2,
  total: 4,
  windowDays: 90,
  quietDays: 60
};

export const TRIG = {
  season: 'Season window',
  overdue: 'Overdue',
  life_event: 'Life event',
  follow_on: 'Follow-on service',
  interval: 'Regular interval',
  reminder: 'Reminder'
};

export const GUESS_TO_DAYS = {
  none: null,
  lt3: 60,
  m6: 180,
  gt12: 400,
  never: 999
};

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

// Canonical copy table keyed by service category (article + noun phrase, past-tense history, reason phrase, chip label)
export const SERVICE_COPY = {
  'AC service': {
    title: 'an AC service',
    history: 'Your AC was last serviced',
    reason_phrase: 'your AC service is usually due every 6 to 12 months',
    chip: 'AC service'
  },
  'Water purifier service': {
    title: 'a water purifier service',
    history: 'Your water purifier was last serviced',
    reason_phrase: 'your water purifier service is usually due every 6 to 12 months',
    chip: 'RO water purifier'
  },
  'Geyser service': {
    title: 'a geyser service',
    history: 'Your geyser was last serviced',
    reason_phrase: 'your geyser service is usually due once a year before winter',
    chip: 'Geyser'
  },
  'Kitchen chimney cleaning': {
    title: 'a kitchen chimney cleaning',
    history: 'Your chimney was last cleaned',
    reason_phrase: 'your kitchen chimney usually needs cleaning every 3 to 6 months',
    chip: 'Kitchen chimney'
  },
  'Washing machine service': {
    title: 'a washing machine service',
    history: 'Your washing machine was last serviced',
    reason_phrase: 'your washing machine is usually serviced every 3 to 6 months',
    chip: 'Washing machine'
  },
  'Refrigerator service': {
    title: 'a refrigerator service',
    history: 'Your refrigerator was last serviced',
    reason_phrase: 'your refrigerator is usually serviced every 3 to 6 months',
    chip: 'Refrigerator'
  },
  'Microwave service': {
    title: 'a microwave service',
    history: 'Your microwave was last serviced',
    reason_phrase: 'your microwave is usually serviced about once a year',
    chip: 'Microwave'
  },
  'Sofa or mattress cleaning': {
    title: 'a sofa or mattress cleaning',
    history: 'Your sofa or mattress was last cleaned',
    reason_phrase: 'your sofa or mattress is usually cleaned every 6 to 12 months',
    chip: 'Sofa and mattress'
  },
  'Bathroom cleaning': {
    title: 'a bathroom cleaning',
    history: 'Your bathroom was last cleaned',
    reason_phrase: 'bathroom cleaning is usually due every 1 to 3 months',
    chip: 'Bathroom'
  },
  'Deep cleaning': {
    title: 'a deep clean',
    history: 'Your home was last deep cleaned',
    reason_phrase: 'a home deep clean is usually due every 6 to 12 months',
    chip: 'Deep cleaning'
  },
  'Pest control': {
    title: 'pest control',
    history: 'Your home was last treated for pests',
    reason_phrase: 'pest control is usually due every 3 to 6 months',
    chip: 'Pest control'
  },
  Salon: {
    title: 'a salon visit',
    history: 'Your last salon visit was',
    reason_phrase: 'your own salon bookings follow a regular gap',
    chip: 'Salon'
  }
};

export const DISPLAY_NAMES = Object.fromEntries(
  Object.entries(SERVICE_COPY).map(([k, v]) => [k, v.chip])
);

export function getServiceCopy(category) {
  return (
    SERVICE_COPY[category] || {
      title: category || 'a home service',
      history: 'This service was last completed',
      reason_phrase: 'this service is due around now',
      chip: category || 'Home service'
    }
  );
}

export function displayName(category) {
  return getServiceCopy(category).chip;
}

// Compute 1-based month (1..12) from simulated season, currentDays, and offsetDays
export function computeDueMonth(seasonKey, currentDays, offsetDays) {
  const baseMonth = SEASONS[seasonKey]?.monthIndex ?? 2; // 0-based (March = 2)
  const elapsedMonths = Math.round((Number(currentDays || 0) + Number(offsetDays || 0)) / 30);
  const idx = ((baseMonth + elapsedMonths) % 12 + 12) % 12;
  return idx + 1; // 1..12
}

// Convert a simulated offset into a natural month name (NEVER day counts)
export function monthFromOffset(seasonKey, currentDays, offsetDays) {
  const m = computeDueMonth(seasonKey, currentDays, offsetDays);
  return MONTH_NAMES[m - 1];
}

// Single canonical due-window formatter (month 1..12).
// AC: ", before summer" ONLY for February (2) or March (3).
// Geyser: ", before winter" ONLY for October (10) or November (11).
// Non-seasonal services: plain "Around <Month>".
export function formatDueWindow({ category, month }) {
  const m = ((Number(month) - 1) % 12 + 12) % 12 + 1; // 1..12
  const monthName = MONTH_NAMES[m - 1];

  if (category === 'AC service') {
    return m === 2 || m === 3 ? `Around ${monthName}, before summer` : `Around ${monthName}`;
  }
  if (category === 'Geyser service') {
    return m === 10 || m === 11 ? `Around ${monthName}, before winter` : `Around ${monthName}`;
  }
  return `Around ${monthName}`;
}

// Season-aware next-due calculation (used by Passport, My home, hold messages, and SMS preview).
// serviceMonth: 1..12, intervalMonths: positive integer (or derived from usage for AC/Geyser)
export function computeSeasonAwareDue({ category, serviceMonth, intervalMonths, usage = 'light' }) {
  const sm = ((Number(serviceMonth) - 1) % 12 + 12) % 12 + 1; // 1..12
  const defaultInterval =
    category === 'AC service'
      ? usage === 'heavy'
        ? 4
        : 9
      : category === 'Geyser service'
        ? 12
        : Math.max(1, Math.round(Number(intervalMonths || 6)));
  const iv = intervalMonths != null ? Number(intervalMonths) : defaultInterval;
  const plainAbs = sm + iv;
  const plainM = ((plainAbs - 1) % 12) + 1;

  if (category === 'AC service') {
    // Already in Feb-Mar and at least 4 months after service
    if ((plainM === 2 || plainM === 3) && plainAbs - sm >= 4) {
      return { month: plainM, label: formatDueWindow({ category, month: plainM }) };
    }
    // Find the next pre-summer February (m=2) at or after plainAbs
    const toFebFromPlain = (2 - plainM + 12) % 12;
    const febAbs = plainAbs + toFebFromPlain;
    const spanMonths = febAbs - sm;

    // Never show a window earlier than 4 months after the service.
    // Snap to next Feb before summer if within reasonable cycle (<= 14 months for light, <= 12 for heavy);
    // otherwise keep plain month (never with "before summer").
    const maxSpan = usage === 'heavy' ? 11 : 14;
    if (spanMonths >= 4 && spanMonths <= maxSpan) {
      return { month: 2, label: formatDueWindow({ category, month: 2 }) };
    }
    // Check if March (m=3) of upcoming cycle is >= 4 months away for late-year services (e.g. Nov)
    const toMarFromService = ((3 - sm + 12) % 12) || 12;
    if (usage === 'heavy' && toMarFromService >= 4 && toMarFromService <= 6) {
      return { month: 3, label: formatDueWindow({ category, month: 3 }) };
    }
    return { month: plainM, label: formatDueWindow({ category, month: plainM }) };
  }

  if (category === 'Geyser service') {
    // Pre-winter window: October (10) to November (11), never earlier than 4 months after service
    if ((plainM === 10 || plainM === 11) && plainAbs - sm >= 4) {
      return { month: plainM, label: formatDueWindow({ category, month: plainM }) };
    }
    const toOctFromPlain = (10 - plainM + 12) % 12;
    const octAbs = plainAbs + toOctFromPlain;
    const spanMonths = octAbs - sm;
    if (spanMonths >= 4 && spanMonths <= 15) {
      return { month: 10, label: formatDueWindow({ category, month: 10 }) };
    }
    return { month: plainM, label: formatDueWindow({ category, month: plainM }) };
  }

  // Non-seasonal services keep their plain month label
  return { month: plainM, label: formatDueWindow({ category, month: plainM }) };
}

// Convert an approximate elapsed interval into natural months/weeks phrasing (NEVER day counts)
export function approxElapsedText(elapsedDays) {
  if (elapsedDays == null || elapsedDays < 0) return 'recently';
  if (elapsedDays < 14) return 'recently';
  if (elapsedDays < 45) {
    const weeks = Math.max(2, Math.round(elapsedDays / 7));
    return `about ${weeks} weeks ago`;
  }
  const months = Math.max(2, Math.round(elapsedDays / 30));
  if (months >= 12) return 'over a year ago';
  return `about ${months} months ago`;
}
