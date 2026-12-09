import React from 'react';

export function PassportScreen({
  data,
  passport,
  busy,
  onBack,
  onToggleReminder,
  onTogglePill,
  onAddToCalendar,
  onGoMyHome
}) {
  const { state, reference } = data;
  if (!passport) {
    return (
      <div className="p-lg">
        <button type="button" onClick={onBack} className="text-primary font-label text-label-lg">
          Back
        </button>
        <p className="mt-md text-body-md text-on-surface-variant">Passport not found.</p>
      </div>
    );
  }

  const reminderOn = state.reminders?.[passport.id] !== false;
  // Section 6 & Phase 7: Hide appliance pills for appliances that already have a Passport
  const passportItemKeys = new Set((state.passports || []).map((p) => p.item));
  const visiblePills = (reference.pills || []).filter((pill) => !passportItemKeys.has(pill.key));

  return (
    <div className="flex flex-col flex-1">
      {/* Sticky App Bar with Back Arrow — matches home_passport/code.html */}
      <header className="sticky top-0 z-20 bg-surface px-sm h-[56px] flex items-center gap-sm shadow-[0_1px_3px_rgba(17,17,17,0.06)] shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-on-surface hover:bg-surface-page"
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <h1 className="font-title text-title-lg text-on-surface">Home Passport</h1>
      </header>

      <main className="px-lg py-lg flex flex-col gap-lg pb-12">
        {/* Card 1: Passport details */}
        <article className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-lg">
          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-sm">
              <h2 className="font-title text-title-sm font-bold text-on-surface">{passport.name}</h2>
              <span
                className={`px-sm py-xs rounded-full font-caption text-caption-medium shrink-0 ${
                  passport.src === 'ai' || passport.src === 'gemini'
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : passport.src === 'template'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-surface-page border border-outline text-on-surface-variant'
                }`}
              >
                {passport.src === 'ai' || passport.src === 'gemini'
                  ? 'AI-written'
                  : passport.src === 'template'
                    ? 'Template'
                    : 'Sample'}
              </span>
            </div>
            {passport.receipt && (
              <p className="font-caption text-caption text-on-surface-variant">
                From your receipt: {passport.receipt}
              </p>
            )}
            {passport.note && (
              <p className="font-caption text-caption text-on-surface-variant">
                Your note: {passport.note}
              </p>
            )}
            <p className="font-caption text-[11px] text-on-surface-variant">
              {passport.src === 'ai' || passport.src === 'gemini'
                ? 'AI-written from your receipt and note.'
                : 'Standard package template used.'}
            </p>
          </div>

          {/* Section 1: What was covered */}
          <div className="flex flex-col gap-sm">
            <span className="w-fit px-md py-xs bg-primary-container text-on-primary-container rounded-full font-caption text-caption-medium">
              What was covered
            </span>
            <ul className="flex flex-col gap-xs">
              {(passport.done || []).map((item, idx) => (
                <li key={idx} className="flex items-center gap-sm font-body text-body-md text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-primary shrink-0" aria-hidden="true">
                    check
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Section 2: Watch for in the first week */}
          <div className="flex flex-col gap-sm">
            <span className="w-fit px-md py-xs bg-warning-container text-on-warning-container rounded-full font-caption text-caption-medium">
              Watch for in the first week
            </span>
            <ul className="flex flex-col gap-xs">
              {(passport.watch || []).map((item, idx) => (
                <li key={idx} className="flex items-start gap-sm font-body text-body-md text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-on-warning-container shrink-0 mt-[2px]" aria-hidden="true">
                    visibility
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Section 3: Not included in this service */}
          <div className="flex flex-col gap-sm">
            <span className="w-fit px-md py-xs bg-surface-page border border-outline text-on-surface-variant rounded-full font-caption text-caption-medium">
              Not included in this service
            </span>
            <ul className="flex flex-col gap-xs">
              {(passport.no || []).map((item, idx) => (
                <li key={idx} className="flex items-center gap-sm font-body text-body-md text-on-surface-variant">
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0" aria-hidden="true">
                    remove
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </article>

        {/* Card 2: Estimated next-due window */}
        <article className="bg-primary-container border border-primary/20 rounded-md p-lg flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <span className="font-caption text-caption-medium text-on-primary-container">
              Estimated next-due window
            </span>
            <h2 className="font-title text-title-md font-bold text-on-surface">
              {passport.nextDueText || 'Around next season'}
            </h2>
            <p className="font-caption text-caption text-on-primary-container">
              Worked out from the service type and season, not by the AI.
            </p>
          </div>

          <div className="border-t border-primary/20 pt-md flex items-center justify-between gap-md">
            <span className="font-body text-body-md text-on-surface">Remind me before it is due</span>
            <button
              type="button"
              role="switch"
              aria-checked={reminderOn}
              disabled={busy}
              onClick={() => onToggleReminder(passport.id, !reminderOn)}
              className={`w-12 h-7 rounded-full p-xs flex items-center transition-colors ${
                reminderOn ? 'bg-primary justify-end' : 'bg-outline justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-surface" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAddToCalendar(passport)}
            className="w-full min-h-[44px] px-lg bg-surface text-primary border border-primary rounded-md font-label text-label-lg inline-flex items-center justify-center gap-sm hover:bg-surface/90"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              calendar_today
            </span>
            <span>Add to calendar</span>
          </button>
        </article>

        {/* Card 3: One-tap Appliance Pills (Section 6) */}
        {visiblePills.length > 0 && (
          <article className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-sm font-bold text-on-surface">
                Want reminders for your other appliances too?
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Tap what you have at home. No dates needed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              {visiblePills.map((pill) => {
                const selected = state.profile?.items?.[pill.key] === true;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    disabled={busy}
                    aria-pressed={selected}
                    onClick={() => onTogglePill(pill.key)}
                    className={`h-[40px] px-lg rounded-full inline-flex items-center gap-xs transition-colors ${
                      selected
                        ? 'bg-primary-container text-on-primary-container border border-primary font-label text-label-lg'
                        : 'bg-surface text-on-surface border border-outline font-body text-body-md hover:border-primary'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[18px] ${
                        selected ? 'text-primary' : 'text-on-surface-variant'
                      }`}
                      aria-hidden="true"
                    >
                      {selected ? 'check' : 'add'}
                    </span>
                    <span>{pill.label}</span>
                  </button>
                );
              })}
            </div>
          </article>
        )}

        <button
          type="button"
          onClick={onGoMyHome}
          className="w-full min-h-[48px] px-lg bg-surface text-primary border border-primary rounded-md font-label text-label-lg inline-flex items-center justify-center hover:bg-primary-container transition-colors"
        >
          View in My home
        </button>
      </main>
    </div>
  );
}
