import React from 'react';

function approxAgoText(elapsedDays) {
  if (elapsedDays == null || elapsedDays < 14) return 'Done recently';
  if (elapsedDays < 45) {
    const w = Math.max(2, Math.round(elapsedDays / 7));
    return `Done about ${w} weeks ago`;
  }
  const m = Math.max(2, Math.round(elapsedDays / 30));
  if (m >= 12) return 'Done over a year ago';
  return `Done about ${m} months ago`;
}

export function MyHomeScreen({
  data,
  onNavigate,
  onViewPassport
}) {
  const { state, computed } = data;
  const decision = state.agent?.decision;
  const hasLiveNudge = Boolean(decision && decision.action === 'nudge' && !state.holdout);
  const knownCount = Object.values(state.profile?.items || {}).filter((v) => v === true).length;

  return (
    <div className="flex flex-col flex-1">
      {/* Header — matches my_home/code.html */}
      <header className="bg-surface px-lg h-[56px] border-b border-outline flex items-center justify-between gap-sm shrink-0">
        <h1 className="font-title text-title-lg font-bold text-on-surface">My home</h1>
        <button
          type="button"
          onClick={() => onNavigate('improve')}
          className="min-h-[44px] inline-flex items-center font-label text-label-lg text-primary hover:underline"
        >
          Improve reminders
        </button>
      </header>

      <main className="px-lg py-lg flex flex-col gap-xl pb-12">
        {/* Home Next Status Card */}
        <section aria-label="Home Next status">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`w-full rounded-md p-lg flex items-center justify-between gap-md text-left border ${
              hasLiveNudge
                ? 'bg-warning-container border-outline'
                : 'bg-primary-container border-primary/20'
            }`}
          >
            <div className="flex items-start gap-md">
              <span
                className={`material-symbols-outlined text-[22px] shrink-0 ${
                  hasLiveNudge ? 'text-on-warning-container' : 'text-primary'
                }`}
                aria-hidden="true"
              >
                {hasLiveNudge ? 'notifications' : 'assignment_turned_in'}
              </span>
              <div className="flex flex-col gap-xs">
                <h2
                  className={`font-title text-title-sm font-bold ${
                    hasLiveNudge ? 'text-on-surface' : 'text-on-primary-container'
                  }`}
                >
                  {hasLiveNudge ? decision.title : 'Home Next: all on track'}
                </h2>
                <p
                  className={`font-body text-body-md ${
                    hasLiveNudge ? 'text-on-surface' : 'text-on-primary-container'
                  }`}
                >
                  {hasLiveNudge ? decision.body : computed.holdMessage}
                </p>
              </div>
            </div>
            <span
              className={`material-symbols-outlined text-[20px] shrink-0 ${
                hasLiveNudge ? 'text-on-warning-container' : 'text-on-primary-container'
              }`}
              aria-hidden="true"
            >
              chevron_right
            </span>
          </button>
        </section>

        {/* Home Passports List */}
        <section aria-labelledby="passports-heading" className="flex flex-col gap-md">
          <h2 id="passports-heading" className="font-title text-title-md font-bold text-on-surface">
            Home Passports
          </h2>

          {(state.passports || []).length > 0 ? (
            <div className="bg-surface border border-outline rounded-md overflow-hidden divide-y divide-outline">
              {(state.passports || []).map((pp) => {
                const elapsed = Math.max(0, Number(state.days || 0) - Number(pp.jobDay || 0));
                return (
                  <button
                    key={pp.id}
                    type="button"
                    onClick={() => onViewPassport(pp.id)}
                    className="w-full min-h-[64px] p-lg flex items-center justify-between gap-md text-left hover:bg-surface-page transition-colors"
                  >
                    <div className="flex flex-col gap-xs min-w-0">
                      <span className="font-title text-title-sm font-bold text-on-surface">
                        {pp.name}
                      </span>
                      <span className="font-caption text-caption text-on-surface-variant">
                        {approxAgoText(elapsed)} · Next: {pp.nextDueText || 'Around next season'}
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant shrink-0" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
              <p className="font-body text-body-md text-on-surface-variant">
                No Home Passports yet. Add a past receipt line in Bookings to keep a clear record of what was covered.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="min-h-[44px] px-lg bg-primary text-on-primary rounded-md font-label text-label-lg"
              >
                Add last service
              </button>
            </div>
          )}

          {/* Muted Home-Icon Summary Line */}
          <div className="flex items-center gap-xs text-on-surface-variant pt-xs">
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0" aria-hidden="true">
              home
            </span>
            <span className="font-caption text-caption-medium text-on-surface-variant">
              {knownCount} {knownCount === 1 ? 'item' : 'items'} known, {state.profile?.city || 'Pune'}
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
