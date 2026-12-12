import React, { useState } from 'react';

const HERO_IMG = '/stitch/ac_hero.jpg';
const IMG_SERVICE = '/stitch/ac_repair.jpg';
const IMG_DEEP = '/stitch/deep_cleaning.jpg';
const IMG_GAS = '/stitch/pest_control.jpg';
const IMG_REPAIR = '/stitch/washing_machine.jpg';

const CATEGORIES = [
  { label: 'Service', img: IMG_SERVICE },
  { label: 'Deep clean', img: IMG_DEEP },
  { label: 'Gas refill', img: IMG_GAS },
  { label: 'Repair', img: IMG_REPAIR },
  { label: 'Install', img: HERO_IMG }
];

const PACKAGES = {
  'AC service': [
    { id: 'ac-lite', title: 'Split AC Lite Service', rating: '4.76 (978k)', duration: '55 mins', price: 200, img: IMG_SERVICE },
    { id: 'ac-foam', title: 'Foam-Jet AC Service', rating: '4.82 (412k)', duration: '60 mins', price: 500, img: IMG_DEEP },
    { id: 'ac-deep', title: 'AC Deep Clean & Inspection', rating: '4.79 (184k)', duration: '75 mins', price: 799, img: IMG_REPAIR }
  ],
  'Water purifier service': [
    { id: 'ro-std', title: 'RO Routine Service & TDS Check', rating: '4.80 (120k)', duration: '45 mins', price: 399, img: IMG_SERVICE }
  ],
  'Geyser service': [
    { id: 'gey-std', title: 'Storage Geyser Descaling & Check', rating: '4.74 (85k)', duration: '45 mins', price: 449, img: IMG_REPAIR }
  ],
  'Deep cleaning': [
    { id: 'deep-2bhk', title: 'Full Home Deep Cleaning (2 BHK)', rating: '4.85 (210k)', duration: '4 hours', price: 3499, img: IMG_DEEP }
  ],
  'Pest control': [
    { id: 'pest-gen', title: 'General Cockroach & Ant Control', rating: '4.79 (165k)', duration: '60 mins', price: 899, img: IMG_GAS }
  ],
  'Bathroom cleaning': [
    { id: 'bath-int', title: 'Intense Bathroom Cleaning', rating: '4.81 (520k)', duration: '60 mins', price: 499, img: IMG_DEEP }
  ],
  'Kitchen chimney cleaning': [
    { id: 'chim-deep', title: 'Chimney Deep Degreasing', rating: '4.77 (92k)', duration: '60 mins', price: 699, img: IMG_SERVICE }
  ],
  'Washing machine service': [
    { id: 'wash-std', title: 'Drum Descaling & Check', rating: '4.75 (68k)', duration: '45 mins', price: 499, img: IMG_REPAIR }
  ],
  'Refrigerator service': [
    { id: 'fr-std', title: 'Coil Clean & Cooling Check', rating: '4.73 (54k)', duration: '45 mins', price: 449, img: IMG_SERVICE }
  ],
  'Microwave service': [
    { id: 'mw-std', title: 'Microwave Clean & Heating Check', rating: '4.72 (31k)', duration: '40 mins', price: 399, img: IMG_REPAIR }
  ],
  'Sofa or mattress cleaning': [
    { id: 'sofa-3', title: '3-Seater Sofa Shampooing', rating: '4.84 (190k)', duration: '60 mins', price: 799, img: IMG_DEEP }
  ],
  Salon: [
    { id: 'sal-std', title: 'Salon At Home — Standard Session', rating: '4.86 (640k)', duration: '60 mins', price: 799, img: IMG_SERVICE }
  ]
};

const DATES = [
  { day: 'Sat', num: '16', label: 'Sat, Jul 16' },
  { day: 'Sun', num: '17', label: 'Sun, Jul 17' },
  { day: 'Mon', num: '18', label: 'Mon, Jul 18' }
];

const TIMES = ['07:00 AM', '08:00 AM', '09:30 AM', '11:00 AM', '02:00 PM', '04:30 PM'];

export function ServicesScreen({
  category,
  city,
  onBack,
  onGoMyHome,
  onConfirmBooking
}) {
  const activeCat = category || 'AC service';
  const pkgs = PACKAGES[activeCat] || PACKAGES['AC service'];
  const [cart, setCart] = useState({ [pkgs[0].id]: 1 });
  const [step, setStep] = useState('catalog'); // catalog | plan | checkout | slot | confirmed
  const [activeFilter, setActiveFilter] = useState('');
  const [sectionOpen, setSectionOpen] = useState(true);
  const [selectedDate, setSelectedDate] = useState(DATES[1]);
  const [selectedTime, setSelectedTime] = useState(TIMES[0]);

  const totalItems = Object.values(cart).reduce((a, b) => a + b, 0);
  const totalPrice = pkgs.reduce((sum, p) => sum + (cart[p.id] || 0) * p.price, 0);
  const displayTitle = activeCat === 'AC service' ? 'AC Care' : activeCat;

  const updateQty = (id, delta) => {
    setCart((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta)
    }));
  };

  const demoBanner = (
    <div
      role="note"
      className="bg-warning-container border-b border-outline px-lg py-sm font-caption text-[12px] leading-[16px] font-medium text-on-surface shrink-0"
    >
      Demo only: no booking is made and no professional is contacted.
    </div>
  );

  /* STEP 4: DEMO CONFIRMATION */
  if (step === 'confirmed') {
    return (
      <div className="flex flex-col flex-1">
        <header className="sticky top-0 z-20 bg-surface px-sm h-[56px] flex items-center gap-sm shadow-[0_1px_3px_rgba(17,17,17,0.06)] shrink-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Home"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-on-surface hover:bg-surface-page"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
          <h1 className="font-title text-title-lg text-on-surface">Confirmation</h1>
        </header>

        {demoBanner}

        <main className="px-lg pt-xl pb-xl flex flex-col gap-xl">
          <section className="flex flex-col items-center text-center gap-md">
            <div className="w-20 h-20 rounded-full bg-primary-container flex items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[32px]">check</span>
              </div>
            </div>

            <div className="flex flex-col gap-xs">
              <h1 className="font-title text-title-lg font-bold text-on-surface">Demo confirmation</h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Nothing was booked. In the real app this step would use the existing Urban Company booking flow.
              </p>
              <p className="font-caption text-caption text-on-surface-variant tabular-nums">
                {selectedDate.label} at {selectedTime}, Kesnand Rd
              </p>
            </div>
          </section>

          <section aria-labelledby="next-steps-heading">
            <article className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
              <h2 id="next-steps-heading" className="font-title text-title-sm font-bold text-on-surface">
                What happens next
              </h2>
              <ol className="flex flex-col gap-md">
                <li className="flex items-start gap-md">
                  <div className="w-8 h-8 rounded-full bg-surface-page border border-outline text-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">engineering</span>
                  </div>
                  <p className="font-body text-body-md text-on-surface pt-xs">
                    In the real app, a professional would be assigned
                  </p>
                </li>
                <li className="flex items-start gap-md">
                  <div className="w-8 h-8 rounded-full bg-surface-page border border-outline text-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">notifications_active</span>
                  </div>
                  <p className="font-body text-body-md text-on-surface pt-xs">
                    In the real app, you would get a reminder
                  </p>
                </li>
                <li className="flex items-start gap-md">
                  <div className="w-8 h-8 rounded-full bg-surface-page border border-outline text-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">verified_user</span>
                  </div>
                  <p className="font-body text-body-md text-on-surface">
                    In the real app, after the service we create your Home Passport from your receipt
                  </p>
                </li>
              </ol>
            </article>
          </section>

          <section>
            <article className="bg-primary-container border border-primary/20 rounded-md p-lg flex items-start gap-md">
              <span className="material-symbols-outlined text-[22px] text-primary shrink-0">
                assignment_turned_in
              </span>
              <div className="flex flex-col gap-xs">
                <h2 className="font-title text-title-sm font-bold text-on-primary-container">
                  Your Home Passport
                </h2>
                <p className="font-body text-body-md text-on-primary-container">
                  Once completed, your service record will live in My home so you never forget what was covered.
                </p>
              </div>
            </article>
          </section>

          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[48px] bg-primary text-on-primary rounded-md font-label text-label-lg"
          >
            Back to Home
          </button>
        </main>
      </div>
    );
  }

  /* STEP 3: SELECT SLOT — exact match to summary_select_slot/code.html */
  if (step === 'slot') {
    return (
      <div className="flex flex-col flex-1">
        <header className="sticky top-0 z-20 bg-surface px-sm h-[56px] flex items-center gap-sm shadow-[0_1px_3px_rgba(17,17,17,0.06)] shrink-0">
          <button
            type="button"
            onClick={() => setStep('checkout')}
            aria-label="Back"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-on-surface hover:bg-surface-page"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <h1 className="font-title text-title-lg text-on-surface">Select slot</h1>
        </header>

        {demoBanner}

        <main className="px-lg py-lg flex flex-col gap-lg pb-24">
          <div className="min-h-[44px] flex items-center justify-between gap-sm">
            <div className="flex items-center gap-sm min-w-0">
              <span className="material-symbols-outlined text-[20px] text-primary shrink-0">home</span>
              <span className="font-body text-body-md text-on-surface truncate">
                Home - D 105, Kesnand Rd, {city || 'Pune'}
              </span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant shrink-0">
              chevron_right
            </span>
          </div>

          <div className="border-t border-outline" />

          <section className="flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-md font-bold text-on-surface">Select date of service</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Your service will take about 60 minutes
              </p>
            </div>
            <div className="grid grid-cols-3 gap-sm">
              {DATES.map((d) => {
                const active = selectedDate.num === d.num;
                return (
                  <button
                    key={d.num}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedDate(d)}
                    className={`min-h-[68px] p-md rounded-md border flex flex-col items-center justify-center gap-xs transition-colors ${
                      active
                        ? 'bg-primary-container border-primary text-on-primary-container'
                        : 'bg-surface border-outline text-on-surface hover:border-primary'
                    }`}
                  >
                    <span className="font-caption text-caption-medium">{d.day}</span>
                    <span className="font-title text-title-sm tabular-nums">{d.num}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="bg-surface-page border border-outline rounded-md p-md flex items-center gap-sm">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant shrink-0">
              credit_card
            </span>
            <p className="font-caption text-caption-medium text-on-surface">
              Free cancellation until 2 hours before your slot
            </p>
          </div>

          <section className="flex flex-col gap-md">
            <h2 className="font-title text-title-md font-bold text-on-surface">Time to start the service</h2>
            <div className="grid grid-cols-3 gap-sm">
              {TIMES.map((t) => {
                const active = selectedTime === t;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTime(t)}
                    className={`min-h-[44px] px-sm rounded-sm border font-caption text-caption-medium tabular-nums transition-colors ${
                      active
                        ? 'bg-primary-container border-primary text-on-primary-container'
                        : 'bg-surface border-outline text-on-surface hover:border-primary'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </section>

          <button
            type="button"
            onClick={async () => {
              await onConfirmBooking(activeCat);
              setStep('confirmed');
            }}
            className="w-full min-h-[48px] bg-primary text-on-primary rounded-md font-label text-label-lg"
          >
            Confirm (demo)
          </button>
        </main>
      </div>
    );
  }

  /* STEP 2: SUMMARY CHECKOUT — exact match to summary_checkout/code.html */
  if (step === 'checkout') {
    return (
      <div className="flex flex-col flex-1">
        <header className="sticky top-0 z-20 bg-surface px-sm h-[56px] flex items-center gap-sm shadow-[0_1px_3px_rgba(17,17,17,0.06)] shrink-0">
          <button
            type="button"
            onClick={() => setStep('catalog')}
            aria-label="Back"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-on-surface hover:bg-surface-page"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <h1 className="font-title text-title-lg text-on-surface">Summary</h1>
        </header>

        {demoBanner}

        <main className="px-lg py-lg flex flex-col gap-xl pb-24">
          <section className="flex flex-col gap-md">
            <h2 className="font-title text-title-md font-bold text-on-surface">Your orders</h2>
            {pkgs
              .filter((p) => (cart[p.id] || 0) > 0)
              .map((p) => (
                <article
                  key={p.id}
                  className="bg-surface border border-outline rounded-md p-lg flex items-start justify-between gap-md"
                >
                  <div className="flex items-start gap-md min-w-0">
                    <img
                      src={p.img}
                      alt={p.title}
                      className="w-[72px] h-[72px] rounded-md object-cover border border-outline shrink-0"
                    />
                    <div className="flex flex-col gap-xs min-w-0">
                      <h3 className="font-title text-title-sm text-on-surface">{p.title}</h3>
                      <div className="flex items-center gap-xs text-on-surface-variant">
                        <span className="material-symbols-outlined text-[14px] text-primary icon-filled">
                          star
                        </span>
                        <span className="font-caption text-caption tabular-nums">
                          {p.rating} | {p.duration}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep('catalog')}
                        className="min-h-[36px] inline-flex items-center font-label text-label-lg text-primary underline w-fit"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-xs shrink-0">
                    <div className="w-[72px] h-[36px] bg-primary-container text-on-primary-container border border-primary rounded-sm font-label text-label-lg inline-flex items-center justify-between px-xs">
                      <button
                        type="button"
                        onClick={() => updateQty(p.id, -1)}
                        className="w-6 h-full inline-flex items-center justify-center text-primary"
                      >
                        -
                      </button>
                      <span className="tabular-nums">{cart[p.id]}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(p.id, 1)}
                        className="w-6 h-full inline-flex items-center justify-center text-primary"
                      >
                        +
                      </button>
                    </div>
                    <span className="font-label text-label-lg text-on-surface tabular-nums">
                      ₹ {p.price * cart[p.id]}
                    </span>
                  </div>
                </article>
              ))}
          </section>

          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-sm">
            <h2 className="font-title text-title-sm text-on-surface">Payment summary</h2>
            <div className="flex items-center justify-between font-body text-body-md text-on-surface-variant">
              <span>Item total</span>
              <span className="tabular-nums">₹ {totalPrice}</span>
            </div>
            <div className="border-t border-outline pt-sm flex items-center justify-between font-label text-label-lg text-on-surface">
              <span>Amount to pay</span>
              <span className="tabular-nums">₹ {totalPrice}</span>
            </div>
          </section>

          <button
            type="button"
            disabled={totalItems === 0}
            onClick={() => setStep('slot')}
            className="w-full min-h-[48px] bg-primary text-on-primary rounded-md font-label text-label-lg disabled:opacity-50"
          >
            Select slot (demo)
          </button>
        </main>
      </div>
    );
  }

  /* STEP 1: AC CARE / SERVICE CATALOG — exact match to ac_care/code.html */
  return (
    <div className="flex flex-col flex-1 relative">
      <header className="sticky top-0 z-20 bg-surface px-sm h-[56px] flex items-center gap-sm shadow-[0_1px_3px_rgba(17,17,17,0.06)] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-on-surface hover:bg-surface-page"
        >
          <span className="material-symbols-outlined text-[22px]">arrow_back</span>
        </button>
        <h1 className="font-title text-title-lg text-on-surface truncate">{displayTitle}</h1>
      </header>

      {/* Full-Width Hero Carousel (160px) — exact match to ac_care/code.html */}
      <section aria-label="Featured service" className="relative h-[160px] w-full overflow-hidden bg-on-surface shrink-0">
        <img src={HERO_IMG} alt="Clean filters, better cooling" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-on-surface/80 via-on-surface/25 to-transparent flex flex-col justify-end p-lg gap-sm">
          <p className="font-title text-title-md text-on-primary">Clean filters, better cooling</p>
          <div className="w-full h-1 bg-on-primary/30 rounded-full overflow-hidden">
            <div className="w-1/3 h-full bg-on-primary rounded-full" />
          </div>
        </div>
      </section>

      <main className="px-lg py-lg flex flex-col gap-xl pb-28">
        {/* Title, Verified Tag, Ratings & Wagholi Bookings Count */}
        <section className="flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm">
            <h2 className="font-title text-title-lg font-bold text-on-surface">{displayTitle}</h2>
            <span className="px-md py-xs bg-surface border border-outline rounded-full inline-flex items-center gap-xs text-primary">
              <span className="material-symbols-outlined text-[16px]">verified_user</span>
              <span className="font-caption text-caption-medium text-on-surface">Verified</span>
            </span>
          </div>
          <div className="flex flex-col gap-xs">
            <div className="flex items-center gap-xs text-on-surface">
              <span className="material-symbols-outlined text-[16px] text-primary icon-filled">star</span>
              <span className="font-body text-body-md text-on-surface tabular-nums">4.78 (355K)</span>
            </div>
            <div className="flex items-center gap-xs text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px]">assignment</span>
              <span className="font-body text-body-md tabular-nums">
                847 bookings this year in Wagholi
              </span>
            </div>
          </div>
        </section>

        {/* Lavender Strip Card: Plan my home care */}
        <section aria-label="Home care planner">
          <button
            type="button"
            onClick={onGoMyHome}
            className="w-full bg-primary-container border border-primary/20 rounded-md p-lg flex items-center justify-between gap-md text-left"
          >
            <div className="flex items-center gap-md">
              <span className="material-symbols-outlined text-[22px] text-primary shrink-0">bookmark</span>
              <div className="flex flex-col">
                <span className="font-title text-title-sm text-on-primary-container">Plan my home care</span>
                <span className="font-caption text-caption text-on-primary-container">
                  Pick what your home needs
                </span>
              </div>
            </div>
            <span className="material-symbols-outlined text-[20px] text-on-primary-container shrink-0">
              chevron_right
            </span>
          </button>
        </section>

        {/* Horizontally Scrolling Outlined Filter Chips */}
        <section aria-label="Filter services">
          <div className="flex items-center gap-sm overflow-x-auto pb-xs no-scrollbar">
            {['Bestsellers', 'Recommended', 'Popular', 'Quick'].map((chip) => {
              const active = activeFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFilter(active ? '' : chip)}
                  className={`h-[40px] px-lg rounded-full font-body text-body-md shrink-0 inline-flex items-center justify-center border transition-colors ${
                    active
                      ? 'bg-primary-container text-on-primary-container border-primary font-medium'
                      : 'bg-surface text-on-surface border-outline hover:border-primary'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </section>

        {/* Categories: 5 Rounded Square Photo Thumbnails */}
        <section aria-labelledby="categories-heading" className="flex flex-col gap-md">
          <h2 id="categories-heading" className="font-title text-title-md text-on-surface">
            Categories
          </h2>
          <div className="flex gap-sm overflow-x-auto pb-xs no-scrollbar">
            {CATEGORIES.map((c) => (
              <div key={c.label} className="w-[72px] shrink-0 flex flex-col items-center gap-sm text-center">
                <img
                  src={c.img}
                  alt={c.label}
                  className="w-[64px] h-[64px] rounded-md object-cover border border-outline"
                />
                <span className="font-caption text-caption-medium text-on-surface">{c.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Collapsible Section: Service and Cleaning */}
        <section className="flex flex-col gap-md">
          <button
            type="button"
            onClick={() => setSectionOpen((o) => !o)}
            aria-expanded={sectionOpen}
            className="min-h-[44px] w-full flex items-center justify-between text-left"
          >
            <h2 className="font-title text-title-md font-bold text-on-surface">Service and Cleaning</h2>
            <span className="material-symbols-outlined text-[22px] text-on-surface">
              {sectionOpen ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {sectionOpen && (
            <div className="flex flex-col gap-md">
              {pkgs.map((p) => {
                const qty = cart[p.id] || 0;
                return (
                  <article
                    key={p.id}
                    className="bg-surface border border-outline rounded-md p-lg flex items-start gap-md"
                  >
                    <img
                      src={p.img}
                      alt={p.title}
                      className="w-[96px] h-[96px] rounded-md object-cover border border-outline shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-xs">
                      <h3 className="font-title text-title-sm text-on-surface">{p.title}</h3>
                      <div className="flex items-center gap-xs text-on-surface-variant">
                        <span className="material-symbols-outlined text-[14px] text-primary icon-filled">
                          star
                        </span>
                        <span className="font-caption text-caption tabular-nums">
                          {p.rating} | {p.duration}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-sm pt-sm">
                        <span className="font-label text-label-lg text-on-surface tabular-nums">
                          ₹ {p.price}
                        </span>
                        {qty > 0 ? (
                          <div className="w-[72px] h-[36px] bg-primary-container text-on-primary-container border border-primary rounded-sm font-label text-label-lg inline-flex items-center justify-between px-xs shrink-0">
                            <button
                              type="button"
                              onClick={() => updateQty(p.id, -1)}
                              aria-label="Decrease quantity"
                              className="w-6 h-full inline-flex items-center justify-center text-primary"
                            >
                              -
                            </button>
                            <span className="tabular-nums">{qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(p.id, 1)}
                              aria-label="Increase quantity"
                              className="w-6 h-full inline-flex items-center justify-center text-primary"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateQty(p.id, 1)}
                            className="w-[72px] h-[36px] bg-surface text-primary border border-primary rounded-sm font-label text-label-lg inline-flex items-center justify-center hover:bg-primary-container shrink-0"
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Sticky Bottom Cart Bar */}
      {totalItems > 0 && (
        <div className="sticky bottom-0 z-20 bg-surface border-t border-outline p-md shadow-[0_-2px_10px_rgba(17,17,17,0.06)]">
          <button
            type="button"
            onClick={() => setStep('checkout')}
            className="w-full min-h-[48px] px-lg bg-primary text-on-primary rounded-md font-label text-label-lg flex items-center justify-between"
          >
            <span className="tabular-nums">
              {totalItems} {totalItems === 1 ? 'item' : 'items'} · ₹ {totalPrice}
            </span>
            <span>View cart</span>
          </button>
        </div>
      )}
    </div>
  );
}
