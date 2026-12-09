import React, { useState } from 'react';

const HOME_SERVICES_TILES = [
  { label: 'Electrical and Plumbing', icon: 'electrical_services', category: 'AC service' },
  { label: 'Cleaning and Pest', icon: 'cleaning_services', category: 'Deep cleaning' },
  { label: 'AC and Appliances', icon: 'ac_unit', category: 'AC service' },
  { label: 'Home repairs', icon: 'handyman', category: 'Washing machine service' },
  { label: 'Home painting', icon: 'format_paint', category: 'Deep cleaning' }
];

const YOUR_HOME_CARE_TILES = [
  { label: 'AC care', icon: 'air', category: 'AC service' },
  { label: 'Water purifier', icon: 'water_drop', category: 'Water purifier service' },
  { label: 'Kitchen chimney', icon: 'kitchen', category: 'Kitchen chimney cleaning' },
  { label: 'Sofa and mattress', icon: 'chair', category: 'Sofa or mattress cleaning' },
  { label: 'Bathroom care', icon: 'bathtub', category: 'Bathroom cleaning' }
];

const TRENDING_SERVICES = [
  {
    label: 'Deep cleaning',
    category: 'Deep cleaning',
    img: '/stitch/deep_cleaning.jpg'
  },
  {
    label: 'TV installing',
    category: 'AC service',
    img: '/stitch/tv_installing.jpg'
  },
  {
    label: 'AC repair',
    category: 'AC service',
    img: '/stitch/ac_repair.jpg'
  },
  {
    label: 'Pest control',
    category: 'Pest control',
    img: '/stitch/pest_control.jpg'
  },
  {
    label: 'Washing machine',
    category: 'Washing machine service',
    img: '/stitch/washing_machine.jpg'
  }
];

export function HomeScreen({
  data,
  busy,
  onNavigate,
  onOpenSearch,
  onOpenService,
  onNudgeFeedback,
  onAnswerQuestion
}) {
  const [showWhy, setShowWhy] = useState(false);
  const { state, computed, reference } = data;
  const decision = state.agent?.decision;
  const hasLiveNudge = Boolean(decision && decision.action === 'nudge' && !state.holdout);
  const trigLabel = hasLiveNudge ? reference.trig[decision.trigger] || 'Home care' : '';
  const hasAnyHistory =
    (state.passports || []).length > 0 ||
    Object.values(state.profile?.items || {}).some((v) => v === true) ||
    (state.salonDays || []).length > 0;
  const activeQuestion = computed.activeQuestion;
  const showSofaCareInline =
    hasLiveNudge &&
    decision.category === 'Sofa or mattress cleaning' &&
    !state.profile?.careAsked;

  const locationLabel =
    !state.profile?.city || state.profile.city.toLowerCase() === 'pune'
      ? 'Kesnand Rd, opp. to Ayurvedic colla...'
      : `Home · ${state.profile.city}`;

  return (
    <div className="flex flex-col flex-1">
      {/* Location & Search Header — exact match to stitch home/code.html */}
      <header className="bg-surface px-lg pt-sm pb-lg border-b border-outline flex flex-col gap-md">
        <div className="flex items-center justify-between gap-sm">
          <button
            type="button"
            onClick={() => onNavigate('improve')}
            className="min-h-[44px] inline-flex items-center gap-xs text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded-sm max-w-full"
          >
            <span className="material-symbols-outlined text-[20px] text-primary shrink-0" aria-hidden="true">
              location_on
            </span>
            <span className="font-label text-label-lg text-on-surface border-b border-dotted border-on-surface-variant truncate">
              {locationLabel}
            </span>
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0" aria-hidden="true">
              expand_more
            </span>
          </button>
        </div>

        {/* 48px Rounded Search Bar */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="relative w-full h-[48px] pl-[44px] pr-lg bg-surface-page border border-outline rounded-full flex items-center text-left hover:border-primary transition-colors"
        >
          <span
            className="material-symbols-outlined text-[20px] text-on-surface-variant absolute left-lg top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <span className="font-body text-body-md text-on-surface-variant">
            Search for services and packages
          </span>
        </button>
      </header>

      {/* Main Scrollable Content — exact Stitch vertical rhythm */}
      <main className="px-lg py-lg flex flex-col gap-xl pb-24">
        {/* Home Next Card: Live Nudge OR New Customer OR Quiet Hold */}
        <section id="care-agent-section" aria-label="Home Next reminder" className="flex flex-col gap-md">
          {hasLiveNudge ? (
            <article className="bg-warning-container border border-outline rounded-md p-lg flex flex-col gap-md">
              <div className="flex items-center justify-between gap-sm">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[18px] text-on-warning-container" aria-hidden="true">
                    notifications
                  </span>
                  <span className="font-label text-label-lg text-on-warning-container">
                    Home Next · {trigLabel}
                  </span>
                </div>
                {state.agent?.src === 'template' && (
                  <span className="px-sm py-[2px] bg-surface/80 border border-outline rounded-full font-caption text-[11px] text-on-surface-variant">
                    Template
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-xs">
                <h1 className="font-title text-title-md font-bold text-on-surface">
                  {decision.title}
                </h1>
                {showSofaCareInline ? (
                  /* Exact match to home_overdue_question/code.html */
                  <div className="flex items-center justify-between gap-sm pt-xs">
                    <p className="font-body text-body-md text-on-surface">
                      Pets, children or allergies at home?
                    </p>
                    <div className="flex items-center gap-xs shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAnswerQuestion({ type: 'sofa_care', answer: 'yes' })}
                        className="min-h-[44px] px-md bg-surface border border-outline rounded-full font-label text-label-lg text-on-surface hover:border-primary"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAnswerQuestion({ type: 'sofa_care', answer: 'no' })}
                        className="min-h-[44px] px-md bg-surface border border-outline rounded-full font-label text-label-lg text-on-surface hover:border-primary"
                      >
                        No
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="font-body text-body-md text-on-surface">{decision.body}</p>
                )}
              </div>

              {/* White Inner Details Panel — exact match to home_details_open/code.html */}
              {showWhy && (
                <div className="bg-surface border border-outline rounded-sm p-md flex flex-col gap-xs">
                  <p className="font-body text-body-md text-on-surface">
                    Reason: {decision.reason}
                  </p>
                  <p className="font-caption text-caption-medium text-on-surface">
                    Trigger: {trigLabel}
                  </p>
                  <p className="font-caption text-caption text-on-surface-variant">
                    We looked at your service history, what you told us, the season and our reminder limits.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-sm pt-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onOpenService(decision.category)}
                  className="min-h-[44px] px-md bg-primary text-on-primary rounded-md font-label text-label-lg inline-flex items-center justify-center hover:opacity-95 transition-colors"
                >
                  Book again
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowWhy(false);
                    onNudgeFeedback({ action: 'ok', category: decision.category });
                  }}
                  className="min-h-[44px] px-md bg-surface text-on-surface border border-outline rounded-md font-label text-label-lg inline-flex items-center justify-center hover:border-primary transition-colors"
                >
                  Yes, all fine
                </button>
              </div>

              <div className="flex items-center justify-between pt-xs">
                <button
                  type="button"
                  onClick={() => setShowWhy((v) => !v)}
                  className="min-h-[44px] inline-flex items-center font-caption text-caption-medium text-on-warning-container underline"
                >
                  {showWhy ? 'Hide details' : 'Why am I seeing this?'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowWhy(false);
                    onNudgeFeedback({ action: 'dismiss', category: decision.category });
                  }}
                  className="min-h-[44px] inline-flex items-center font-caption text-caption-medium text-on-surface-variant hover:text-on-surface"
                >
                  Not relevant
                </button>
              </div>
            </article>
          ) : !hasAnyHistory ? (
            /* Exact match to home_new_customer/code.html */
            <button
              type="button"
              onClick={() => onNavigate('bookings')}
              className="w-full bg-primary-container border border-primary/20 rounded-md p-lg flex items-start justify-between gap-md text-left"
            >
              <div className="flex flex-col gap-xs">
                <h1 className="font-title text-title-sm font-bold text-on-primary-container">
                  Home Next: add your last service
                </h1>
                <p className="font-body text-body-md text-on-primary-container">
                  Add one past booking and we remind you before things are due. No form needed.
                </p>
              </div>
              <span className="material-symbols-outlined text-[20px] text-on-primary-container shrink-0" aria-hidden="true">
                chevron_right
              </span>
            </button>
          ) : (
            /* Exact match to home_quiet/code.html */
            <button
              type="button"
              onClick={() => onNavigate('my_home')}
              className="w-full bg-primary-container border border-primary/20 rounded-md p-lg flex items-center justify-between gap-md text-left"
            >
              <div className="flex items-start gap-md">
                <span className="material-symbols-outlined text-[22px] text-primary shrink-0" aria-hidden="true">
                  assignment_turned_in
                </span>
                <div className="flex flex-col gap-xs">
                  <h1 className="font-title text-title-sm font-bold text-on-primary-container">
                    Home Next: all on track
                  </h1>
                  <p className="font-body text-body-md text-on-primary-container">
                    {computed.holdMessage}
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[20px] text-on-primary-container shrink-0" aria-hidden="true">
                chevron_right
              </span>
            </button>
          )}

          {/* One-tap progressive profiling card — exact match to home_new_customer/code.html */}
          {activeQuestion && (
            <article className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
              <div className="flex items-start gap-sm">
                <span className="material-symbols-outlined text-[20px] text-primary shrink-0" aria-hidden="true">
                  home
                </span>
                <h2 className="font-title text-title-sm text-on-surface">{activeQuestion.title}</h2>
              </div>

              {activeQuestion.type === 'seasonal_yesno' ? (
                <div className="grid grid-cols-2 gap-sm">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAnswerQuestion({
                        type: 'seasonal_yesno',
                        itemKey: activeQuestion.itemKey,
                        answer: 'yes'
                      })
                    }
                    className="min-h-[44px] px-md bg-surface text-on-surface border border-outline rounded-md font-label text-label-lg inline-flex items-center justify-center hover:border-primary hover:bg-primary-container transition-colors"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onAnswerQuestion({
                        type: 'seasonal_yesno',
                        itemKey: activeQuestion.itemKey,
                        answer: 'no'
                      })
                    }
                    className="min-h-[44px] px-md bg-surface text-on-surface border border-outline rounded-md font-label text-label-lg inline-flex items-center justify-center hover:border-primary hover:bg-primary-container transition-colors"
                  >
                    No
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-sm">
                  {activeQuestion.options.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={busy}
                      onClick={() => onAnswerQuestion({ type: 'overdue_quick', answer: opt.key })}
                      className="min-h-[40px] px-lg bg-surface border border-outline rounded-full font-body text-body-md text-on-surface hover:border-primary hover:bg-primary-container transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <p className="font-caption text-caption text-on-surface-variant">
                One tap. Ignore this if you like.
              </p>
            </article>
          )}
        </section>

        {/* Wide Rounded Purple Gradient Banner (160px) with Real Stitch Illustration */}
        <section aria-label="Your home record">
          <button
            type="button"
            onClick={() => onNavigate('my_home')}
            className="w-full h-[160px] rounded-md bg-gradient-to-r from-primary to-on-primary-container p-lg flex items-center justify-between gap-md text-left overflow-hidden"
          >
            <div className="flex flex-col justify-between h-full py-xs max-w-[190px]">
              <h2 className="font-title text-title-lg text-on-primary">
                Let&apos;s plan your home care, Aarav
              </h2>
              <span className="inline-flex items-center gap-xs font-label text-label-lg text-on-primary">
                <span>Your home record</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </span>
            </div>
            <img
              src="/stitch/home_img_1.png"
              alt="Cozy modern home illustration"
              className="w-[104px] h-[104px] rounded-md object-cover shrink-0"
            />
          </button>
        </section>

        {/* Section 1: Home Services (5 horizontal tiles — exact match to stitch) */}
        <section aria-labelledby="home-services-heading" className="flex flex-col gap-md">
          <h2 id="home-services-heading" className="font-title text-title-md text-on-surface">
            Home Services
          </h2>
          <div className="flex gap-sm overflow-x-auto pb-xs no-scrollbar">
            {HOME_SERVICES_TILES.map((tile) => (
              <button
                key={tile.label}
                type="button"
                onClick={() => onOpenService(tile.category)}
                className="w-[84px] shrink-0 flex flex-col items-center gap-sm text-center"
              >
                <div className="w-[64px] h-[64px] rounded-md bg-surface border border-outline flex items-center justify-center text-primary hover:border-primary transition-colors">
                  <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                    {tile.icon}
                  </span>
                </div>
                <span className="font-caption text-caption-medium text-on-surface">
                  {tile.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Section 2: Your Home Care (5 lavender horizontal tiles — exact match to stitch) */}
        <section aria-labelledby="home-care-heading" className="flex flex-col gap-md">
          <h2 id="home-care-heading" className="font-title text-title-md text-on-surface">
            Your Home Care
          </h2>
          <div className="flex gap-sm overflow-x-auto pb-xs no-scrollbar">
            {YOUR_HOME_CARE_TILES.map((tile) => (
              <button
                key={tile.label}
                type="button"
                onClick={() => onOpenService(tile.category)}
                className="w-[84px] shrink-0 flex flex-col items-center gap-sm text-center"
              >
                <div className="w-[64px] h-[64px] rounded-md bg-primary-container border border-outline flex items-center justify-center text-primary hover:border-primary transition-colors">
                  <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                    {tile.icon}
                  </span>
                </div>
                <span className="font-caption text-caption-medium text-on-surface">
                  {tile.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Section 3: Trending Services (5 square photo thumbnails + underlined link) */}
        <section aria-labelledby="trending-heading" className="flex flex-col gap-md">
          <h2 id="trending-heading" className="font-title text-title-md text-on-surface">
            Trending Services
          </h2>
          <div className="flex gap-sm overflow-x-auto pb-xs no-scrollbar">
            {TRENDING_SERVICES.map((svc) => (
              <button
                key={svc.label}
                type="button"
                onClick={() => onOpenService(svc.category)}
                className="w-[88px] shrink-0 flex flex-col gap-sm text-left"
              >
                <img
                  src={svc.img}
                  alt={svc.label}
                  className="w-[88px] h-[88px] rounded-md object-cover border border-outline"
                />
                <span className="font-caption text-caption-medium text-on-surface">
                  {svc.label}
                </span>
              </button>
            ))}
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenService('AC service')}
              className="min-h-[44px] inline-flex items-center font-label text-label-lg text-primary underline"
            >
              Explore all trending services
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
