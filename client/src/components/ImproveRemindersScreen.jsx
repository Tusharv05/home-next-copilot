import React, { useState } from 'react';

const LAST_OPTIONS = [
  { value: 'none', label: 'Not sure' },
  { value: 'lt3', label: 'Under 3 months ago' },
  { value: 'm6', label: 'About 6 months ago' },
  { value: 'gt12', label: '1+ year ago' },
  { value: 'never', label: 'Never' }
];

export function ImproveRemindersScreen({ data, busy, onBack, onSave }) {
  const { state, reference } = data;
  const p = state.profile || {};

  const [city, setCity] = useState(p.city || 'Pune');
  const [items, setItems] = useState({ ...(p.items || {}) });
  const [acs, setAcs] = useState(Number(p.acs || 1));
  const [last, setLast] = useState({ ...(p.last || {}) });
  const [pets, setPets] = useState(Boolean(p.pets));
  const [kids, setKids] = useState(Boolean(p.kids));
  const [allergy, setAllergy] = useState(Boolean(p.allergy));
  const [deepOverdue, setDeepOverdue] = useState(Boolean(p.deepOverdue));
  const [move, setMove] = useState(p.move || 'none');

  const toggleItem = (key) => {
    setItems((prev) => ({ ...prev, [key]: prev[key] === true ? false : true }));
  };

  const ownedItems = (reference.items || []).filter((it) => items[it.key] === true);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSave({
      city,
      items,
      acs,
      last,
      pets,
      kids,
      allergy,
      deepOverdue,
      move
    });
  };

  return (
    <div className="flex flex-col flex-1">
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
        <h1 className="font-title text-title-lg text-on-surface">Improve my reminders</h1>
      </header>

      <form onSubmit={handleSubmit} className="px-lg py-lg flex flex-col gap-lg pb-12">
        <section className="flex flex-col gap-xs">
          <h2 className="font-title text-title-md font-bold text-on-surface">Optional extras</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Reminders already work without this. Add only what you like, and skip the rest.
          </p>
        </section>

        {/* City */}
        <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-xs">
          <label htmlFor="city-input" className="font-title text-title-sm text-on-surface">
            City
          </label>
          <input
            id="city-input"
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Pune or Bengaluru"
            className="w-full h-[48px] px-md bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </section>

        {/* What is in your home? */}
        <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
          <h2 className="font-title text-title-sm text-on-surface">What is in your home?</h2>
          <div className="flex flex-wrap items-center gap-sm">
            {(reference.items || []).map((it) => {
              const selected = items[it.key] === true;
              return (
                <button
                  key={it.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleItem(it.key)}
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
                  <span>{it.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Number of ACs */}
        <section className="bg-surface border border-outline rounded-md p-lg flex items-center justify-between gap-md">
          <span className="font-title text-title-sm text-on-surface">How many air conditioners?</span>
          <div className="w-[72px] h-[36px] bg-primary-container text-on-primary-container border border-primary rounded-sm font-label text-label-lg inline-flex items-center justify-between px-xs shrink-0">
            <button
              type="button"
              onClick={() => setAcs((n) => Math.max(0, n - 1))}
              aria-label="Decrease AC count"
              className="w-6 h-full inline-flex items-center justify-center text-primary"
            >
              -
            </button>
            <span className="tabular-nums">{acs}</span>
            <button
              type="button"
              onClick={() => setAcs((n) => Math.min(8, n + 1))}
              aria-label="Increase AC count"
              className="w-6 h-full inline-flex items-center justify-center text-primary"
            >
              +
            </button>
          </div>
        </section>

        {/* Optional last-serviced guesses */}
        {ownedItems.length > 0 && (
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-sm text-on-surface">When was each last serviced?</h2>
              <p className="font-caption text-caption text-on-surface-variant">Optional. A guess is fine.</p>
            </div>
            <div className="flex flex-col gap-md">
              {ownedItems.map((it) => (
                <div key={it.key} className="flex items-center justify-between gap-md">
                  <label htmlFor={`last-${it.key}`} className="font-body text-body-md text-on-surface">
                    {it.label}
                  </label>
                  <select
                    id={`last-${it.key}`}
                    value={last[it.key] || 'none'}
                    onChange={(e) => setLast((prev) => ({ ...prev, [it.key]: e.target.value }))}
                    className="h-[44px] px-md bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {LAST_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Cleaning factors */}
        <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
          <h2 className="font-title text-title-sm text-on-surface">Anything that affects cleaning?</h2>
          <div className="flex flex-wrap items-center gap-sm">
            {[
              { label: 'Pets', val: pets, set: setPets },
              { label: 'Children', val: kids, set: setKids },
              { label: 'Allergies', val: allergy, set: setAllergy },
              { label: 'Deep clean is overdue', val: deepOverdue, set: setDeepOverdue }
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                aria-pressed={chip.val}
                onClick={() => chip.set(!chip.val)}
                className={`h-[40px] px-lg rounded-full inline-flex items-center gap-xs transition-colors ${
                  chip.val
                    ? 'bg-primary-container text-on-primary-container border border-primary font-label text-label-lg'
                    : 'bg-surface text-on-surface border border-outline font-body text-body-md'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    chip.val ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                  aria-hidden="true"
                >
                  {chip.val ? 'check' : 'add'}
                </span>
                <span>{chip.label}</span>
              </button>
            ))}
          </div>
          <p className="font-caption text-caption text-on-surface-variant">
            Pets, children or allergies shorten how often sofas and mattresses need cleaning.
          </p>
        </section>

        {/* Move or lease change */}
        <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
          <h2 className="font-title text-title-sm text-on-surface">Move or lease change?</h2>
          <div className="flex flex-wrap gap-sm">
            {[
              { key: 'none', label: 'None' },
              { key: 'in', label: 'Just moved in' },
              { key: 'out', label: 'Lease ending soon' }
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={move === opt.key}
                onClick={() => setMove(opt.key)}
                className={`h-[40px] px-lg rounded-full inline-flex items-center gap-xs transition-colors ${
                  move === opt.key
                    ? 'bg-primary-container text-on-primary-container border border-primary font-label text-label-lg'
                    : 'bg-surface text-on-surface border border-outline font-body text-body-md'
                }`}
              >
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </section>

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[48px] bg-primary text-on-primary rounded-md font-label text-label-lg hover:opacity-95 disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save preferences'}
        </button>
      </form>
    </div>
  );
}
