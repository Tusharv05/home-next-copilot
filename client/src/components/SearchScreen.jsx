import React, { useState } from 'react';

export function SearchScreen({ data, onBack, onSelectService }) {
  const [query, setQuery] = useState('');
  const { state, reference } = data;
  const recentPassport = (state.passports || [])[0];
  const allServices = (reference.cadence || []).filter((c) => c.type === 'periodic');

  const filtered = allServices.filter((s) =>
    s.category.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface px-sm py-sm border-b border-outline flex items-center gap-sm shrink-0">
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
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search services (AC, purifier, salon...)"
          className="flex-1 h-[44px] px-md bg-surface-page border border-outline rounded-full font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
        />
      </header>

      <main className="px-lg py-lg flex flex-col gap-lg pb-12">
        {recentPassport && !query.trim() && (
          <section className="flex flex-col gap-sm">
            <h2 className="font-caption text-caption-medium text-on-surface-variant">
              Recent service shortcut
            </h2>
            <button
              type="button"
              onClick={() => onSelectService(recentPassport.name)}
              className="bg-primary-container border border-primary/20 rounded-md p-md flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-sm">
                <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
                  history
                </span>
                <div>
                  <p className="font-label text-label-lg text-on-primary-container">
                    {recentPassport.name}
                  </p>
                  <p className="font-caption text-caption text-on-primary-container">
                    Book again or view packages
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[20px] text-on-primary-container" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </section>
        )}

        <section className="flex flex-col gap-sm">
          <h2 className="font-caption text-caption-medium text-on-surface-variant">
            All services
          </h2>
          <div className="bg-surface border border-outline rounded-md divide-y divide-outline overflow-hidden">
            {filtered.map((svc) => (
              <button
                key={svc.id}
                type="button"
                onClick={() => onSelectService(svc.category)}
                className="w-full min-h-[56px] px-lg py-md flex items-center justify-between text-left hover:bg-surface-page"
              >
                <div>
                  <p className="font-label text-label-lg text-on-surface">{svc.category}</p>
                  <p className="font-caption text-caption text-on-surface-variant">
                    Typical cadence: {svc.interval_text}
                  </p>
                </div>
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="p-lg font-body text-body-md text-on-surface-variant">
                No matching services found.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
