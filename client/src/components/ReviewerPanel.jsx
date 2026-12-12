import React, { useState } from 'react';

export function ReviewerPanel({
  data,
  reviewerDetails,
  busy,
  onReviewerAction,
  onRunAgent,
  onPreviewNotification,
  onOpenCheckedTab
}) {
  const [activeTab, setActiveTab] = useState('try'); // try | checked | why
  const [openTrace, setOpenTrace] = useState(null);
  const [activeScenario, setActiveScenario] = useState('fresh');

  const { state, computed, reference, aiConfigured, aiUsage } = data;
  const stats = computed.ledgerStats;
  const agent = state.agent || {};
  const decision = agent.decision;
  const checks = reviewerDetails?.checks || [];
  const trace = reviewerDetails?.trace || [];
  const wouldHave = reviewerDetails?.wouldHave || [];
  const checksPassed = agent.checksPassed ?? checks.filter((c) => c.passed).length;
  const checksTotal = agent.checksTotal ?? checks.length;

  const handleScenario = async (key, payload) => {
    setActiveScenario(key);
    await onReviewerAction(payload);
  };

  return (
    <aside
      aria-label="Home Next Copilot story, controls, and live inspector"
      className="w-full lg:max-w-[540px] flex flex-col gap-lg pt-xs"
    >
      {/* Editorial Title & Story Intro */}
      <div className="flex flex-col gap-sm">
        <h1 className="font-title text-[28px] leading-[34px] font-bold tracking-[-0.4px] text-on-surface">
          Home Next Copilot
        </h1>
        <p className="font-body text-[15px] leading-[22px] text-on-surface-variant">
          A customer-side concept for a home-services app. After a service, it writes a plain-language{' '}
          <strong className="font-semibold text-on-surface">Home Passport</strong> from your receipt and optional note. A{' '}
          <strong className="font-semibold text-on-surface">Home Care Agent</strong> suggests at most one timely next service—every decision passes 12 visible checks.
        </p>
      </div>

      {/* 3 Clean Underline Tabs: Try it | How it's checked | Why it exists */}
      <div className="border-b border-outline flex items-center gap-xl" role="tablist">
        {[
          { id: 'try', label: 'Try it' },
          { id: 'checked', label: "How it's checked" },
          { id: 'why', label: 'Why it exists' }
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'checked' && onOpenCheckedTab) onOpenCheckedTab();
              }}
              className={`pb-md text-[14px] font-medium border-b-2 -mb-[1px] transition-colors ${
                active
                  ? 'border-primary text-on-surface font-semibold'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TRY IT */}
      {activeTab === 'try' && (
        <div className="flex flex-col gap-lg">
          {/* Calm Status Strip */}
          <div
            className={`rounded-md px-lg py-md border text-[13px] leading-[19px] ${
              aiConfigured
                ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
                : 'bg-warning-container/80 border-[#F59E0B]/30 text-[#92400E]'
            }`}
          >
            <span>
              <strong>AI:</strong>{' '}
              {aiConfigured
                ? 'Google Gemini connected (with automatic template fallback if any guardrail trips).'
                : 'Running deterministic template fallback.'}
            </span>
          </div>

          {/* Card 1: Things to try in the app */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <h2 className="font-title text-title-sm font-bold text-on-surface">
              Things to try in the app
            </h2>
            <ol className="flex flex-col gap-sm font-body text-body-md text-on-surface">
              <li className="flex gap-sm">
                <span className="font-semibold text-on-surface-variant">1.</span>
                <span>
                  On <strong>Home</strong>, answer the one-tap seasonal question—no long form needed.
                </span>
              </li>
              <li className="flex gap-sm">
                <span className="font-semibold text-on-surface-variant">2.</span>
                <span>
                  Open <strong>Bookings</strong>, paste a receipt line (or speak a voice note), and generate an AI <strong>Home Passport</strong>.
                </span>
              </li>
              <li className="flex gap-sm">
                <span className="font-semibold text-on-surface-variant">3.</span>
                <span>
                  Tap appliance pills at the bottom of your Passport (like <strong>+ RO Purifier</strong> or <strong>+ Washing Machine</strong>)—no dates asked.
                </span>
              </li>
              <li className="flex gap-sm">
                <span className="font-semibold text-on-surface-variant">4.</span>
                <span>
                  Switch to a sample scenario below, then tap <strong>Why am I seeing this?</strong>, <strong>Yes, all fine</strong>, or <strong>Not relevant</strong> on the reminder card.
                </span>
              </li>
              <li className="flex gap-sm">
                <span className="font-semibold text-on-surface-variant">5.</span>
                <span>
                  Go to <strong>My home</strong> → <strong>Improve reminders</strong> to optionally add your city, appliances, pets or allergies, or a move-in / lease change (everything is skippable).
                </span>
              </li>
            </ol>
          </section>

          {/* Card 2: Change the scenario + Live Agent Summary (FIX 4a, 4c, 4d) */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <h2 className="font-title text-title-sm font-bold text-on-surface">
                Change the scenario
              </h2>
              <span className="font-caption text-caption text-on-surface-variant tabular-nums">
                Reviewer view: raw clock · Day {state.days} · {reference.seasons?.[state.season]?.label}
              </span>
            </div>

            <div className="flex flex-wrap gap-sm">
              {[
                { key: 'fresh', label: 'Fresh customer', payload: { action: 'reset' } },
                { key: 'sample', label: 'Pre-summer · AC due', payload: { action: 'sample' } },
                { key: 'ro', label: 'RO Water Purifier · Overdue', payload: { action: 'sample_ro' } },
                { key: 'salon', label: 'Salon · Repeat due', payload: { action: 'sample_salon' } },
                { key: 'bath', label: 'Bathroom cleaning · reminder due', payload: { action: 'sample_bathroom' } },
                { key: 'follow', label: 'Deep clean done · pest control follow-on', payload: { action: 'sample_follow_on' } },
                { key: 'reminder', label: 'Reminder at 6 to 8 weeks', payload: { action: 'sample_reminder' } },
                { key: 'ff45', label: 'Fast-forward +1.5 mo', payload: { action: 'advance', deltaDays: 45 } },
                { key: 'ff75', label: 'Fast-forward +2.5 mo', payload: { action: 'advance', deltaDays: 75 } }
              ].map((sc) => (
                <button
                  key={sc.key}
                  type="button"
                  disabled={busy}
                  onClick={() => handleScenario(sc.key, sc.payload)}
                  className={`min-h-[36px] px-md rounded-full font-caption text-caption-medium border transition-colors ${
                    activeScenario === sc.key
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-on-surface border-outline hover:border-primary'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            {/* Season switcher, Show SMS, Run Agent & Reset demo */}
            <div className="border-t border-outline pt-md flex flex-wrap items-center justify-between gap-sm">
              <div className="flex flex-wrap items-center gap-xs">
                <span className="font-caption text-caption text-on-surface-variant mr-xs">Season:</span>
                {Object.values(reference.seasons || {}).map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    disabled={busy}
                    onClick={() => onReviewerAction({ action: 'season', season: s.key })}
                    className={`h-[30px] px-sm rounded-full font-caption text-[11px] font-medium border transition-colors ${
                      state.season === s.key
                        ? 'bg-primary-container text-on-primary-container border-primary'
                        : 'bg-surface-page text-on-surface-variant border-outline hover:border-primary'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-xs">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onPreviewNotification}
                  className="h-[34px] px-md bg-surface text-on-surface border border-outline rounded-full font-caption text-caption-medium inline-flex items-center gap-xs hover:border-primary disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[15px] text-[#22C55E]">mail</span>
                  <span>Show SMS</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRunAgent}
                  className="h-[34px] px-md bg-primary text-on-primary rounded-full font-caption text-caption-medium inline-flex items-center gap-xs hover:opacity-95 disabled:opacity-60"
                >
                  <span className={`material-symbols-outlined text-[15px] ${busy ? 'animate-spin' : ''}`}>
                    {busy ? 'progress_activity' : 'play_arrow'}
                  </span>
                  <span>{busy ? 'Running…' : 'Run Agent'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleScenario('fresh', { action: 'reset' })}
                  className="h-[34px] px-md bg-surface text-error border border-outline rounded-full font-caption text-caption-medium hover:border-error disabled:opacity-60"
                >
                  Reset demo
                </button>
              </div>
            </div>

            {aiUsage && (
              <p className="font-caption text-[11px] text-on-surface-variant tabular-nums">
                AI calls this hour: {aiUsage.remindersUsed} of {aiUsage.remindersLimit} reminders, {aiUsage.passportsUsed} of {aiUsage.passportsLimit} Passports
              </p>
            )}

            {/* Inline Live Agent Decision Summary (so reviewer doesn't have to switch tabs) */}
            <div className="border-t border-outline pt-md flex flex-col gap-xs">
              <div className="flex flex-wrap items-center justify-between gap-xs">
                <span className="font-caption text-caption-medium text-on-surface">
                  Live decision:{' '}
                  <strong className="text-primary">
                    {state.holdout
                      ? 'HOLDOUT'
                      : decision?.action === 'nudge'
                        ? `NUDGE · ${decision.category} (${decision.trigger})`
                        : 'HOLD'}
                  </strong>
                </span>
                <span className="px-sm py-[2px] bg-primary-container text-on-primary-container rounded-full font-caption text-[11px] font-medium">
                  Source: {agent.src || 'rule'}
                  {agent.fallbackReason ? ` (${agent.fallbackReason})` : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-xs font-caption text-[11px] text-on-surface-variant">
                <span>
                  Caps (90d): Home {stats.homeCount}/{stats.caps.home} · Salon {stats.salonCount}/{stats.caps.salon} · Total {stats.totalCount}/{stats.caps.total}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('checked');
                    if (onOpenCheckedTab) onOpenCheckedTab();
                  }}
                  className="text-primary font-medium underline"
                >
                  Guardrails: {checksPassed}/{checksTotal} passed
                </button>
              </div>
              {(state.passports || [])[0] && (
                <p className="font-caption text-[11px] text-on-surface-variant">
                  Latest Passport: <strong>{state.passports[0].name}</strong> · Source:{' '}
                  <strong>{state.passports[0].src}</strong>
                  {state.passports[0].fallbackReason ? ` (${state.passports[0].fallbackReason})` : ''}
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: HOW IT'S CHECKED (Live Agent Inspector, 5 tools, 12 guardrails, caps & holdout) */}
      {activeTab === 'checked' && (
        <div className="flex flex-col gap-md">
          {/* Decision & Caps Card */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <div className="flex items-center justify-between gap-sm">
              <h2 className="font-title text-title-sm font-bold text-on-surface">
                Live Agent Decision
              </h2>
              <span className="px-sm py-[2px] bg-primary-container text-on-primary-container rounded-full font-caption text-caption-medium">
                Source: {agent.src || 'rule'}
                {agent.fallbackReason ? ` (${agent.fallbackReason})` : ''}
              </span>
            </div>

            <div className="bg-surface-page border border-outline rounded-sm p-md flex flex-col gap-xs">
              <p className="font-body text-body-md font-semibold text-primary">
                {state.holdout
                  ? 'HOLDOUT (hidden from customer)'
                  : decision?.action === 'nudge'
                    ? `NUDGE → ${decision.category} (${decision.trigger})`
                    : 'HOLD — nothing due right now'}
              </p>
              {decision?.reason && (
                <p className="font-caption text-caption text-on-surface-variant">{decision.reason}</p>
              )}
            </div>

            {/* Rolling 90-day Caps */}
            <div className="grid grid-cols-3 gap-sm text-center">
              <div className="bg-surface-page border border-outline rounded-sm p-sm">
                <p className="font-caption text-on-surface-variant">Home (90d)</p>
                <p className="font-label text-label-lg tabular-nums">
                  {stats.homeCount} / {stats.caps.home}
                </p>
              </div>
              <div className="bg-surface-page border border-outline rounded-sm p-sm">
                <p className="font-caption text-on-surface-variant">Salon (90d)</p>
                <p className="font-label text-label-lg tabular-nums">
                  {stats.salonCount} / {stats.caps.salon}
                </p>
              </div>
              <div className="bg-surface-page border border-outline rounded-sm p-sm">
                <p className="font-caption text-on-surface-variant">Total (90d)</p>
                <p className="font-label text-label-lg tabular-nums">
                  {stats.totalCount} / {stats.caps.total}
                </p>
              </div>
            </div>

            {/* Holdout Control Switch */}
            <div className="flex items-center justify-between gap-md pt-xs border-t border-outline">
              <div>
                <p className="font-label text-label-lg text-on-surface">Holdout control arm</p>
                <p className="font-caption text-caption text-on-surface-variant">
                  Hides cards, preserves caps, logs would-have-sent
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(state.holdout)}
                disabled={busy}
                onClick={() => onReviewerAction({ action: 'holdout', holdout: !state.holdout })}
                className={`w-12 h-7 rounded-full p-xs flex items-center shrink-0 transition-colors ${
                  state.holdout ? 'bg-primary justify-end' : 'bg-outline justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-surface" />
              </button>
            </div>
          </section>

          {/* 12 Deterministic Guardrails */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-sm">
            <h3 className="font-title text-title-sm font-bold text-on-surface">
              Deterministic Guardrails ({checks.length})
            </h3>
            {checks.length > 0 ? (
              <ul className="divide-y divide-outline border border-outline rounded-sm overflow-hidden">
                {checks.map((c, i) => (
                  <li key={i} className="px-md py-xs bg-surface flex items-start gap-sm">
                    <span
                      className={`material-symbols-outlined text-[16px] shrink-0 mt-[2px] ${
                        c.passed ? 'text-success' : 'text-error'
                      }`}
                    >
                      {c.passed ? 'check_circle' : 'cancel'}
                    </span>
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-on-surface">
                        {c.name}
                      </span>
                      <p className="font-caption text-[11px] text-on-surface-variant">{c.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-caption text-caption text-on-surface-variant">
                Run the agent or switch scenarios to inspect live guardrail checks.
              </p>
            )}
          </section>

          {/* 5 Read-Only Tool Calls */}
          {trace.length > 0 && (
            <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-sm">
              <h3 className="font-title text-title-sm font-bold text-on-surface">
                Read-only Agent Tools ({trace.length})
              </h3>
              <div className="border border-outline rounded-sm divide-y divide-outline overflow-hidden">
                {trace.map((t, i) => (
                  <div key={i}>
                    <button
                      type="button"
                      onClick={() => setOpenTrace(openTrace === i ? null : i)}
                      className="w-full px-md py-sm flex items-center justify-between text-left hover:bg-surface-page"
                    >
                      <span className="font-mono text-[12px] text-primary">{t.tool}()</span>
                      <span className="material-symbols-outlined text-[16px] text-on-surface-variant">
                        {openTrace === i ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                    {openTrace === i && (
                      <pre className="px-md pb-md text-[11px] bg-surface-page overflow-x-auto max-h-40 text-on-surface">
                        {JSON.stringify(t.result, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Holdout would-have-sent log */}
          {wouldHave.length > 0 && (
            <section className="bg-warning-container/40 border border-outline rounded-md p-md flex flex-col gap-xs">
              <span className="font-caption text-caption-medium text-on-warning-container">
                Holdout &quot;would-have-sent&quot; log ({wouldHave.length})
              </span>
              {wouldHave.slice(0, 5).map((w, i) => (
                <p key={i} className="font-caption text-[11px] text-on-surface">
                  Day {w.day}: {w.cat} ({w.trigger}, {w.track}) — {w.title}
                </p>
              ))}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: WHY IT EXISTS (Detailed Story, Features, Hypotheses & Guardrails on screen) */}
      {activeTab === 'why' && (
        <div className="flex flex-col gap-md">
          {/* 1. The Story & Problem */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-sm">
            <h2 className="font-title text-title-sm font-bold text-on-surface">
              The story behind Home Next
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Young working professionals and students living in rented homes in Tier 1 and Tier 2 cities book only a few home services a year, then forget what was covered or when the next service is due. Most apps rely on noisy discount coupons that users mute.
            </p>
            <p className="font-body text-body-md text-on-surface-variant">
              <strong>Home Next</strong> takes a calmer, customer-side approach: it builds a readable record from your own receipts and nudges only when a real maintenance trigger applies—designed to lift <strong>90-day repeat bookings</strong> without cutting prices or asking technicians to write notes.
            </p>
          </section>

          {/* 2. Key Features Explained */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <h3 className="font-title text-title-sm font-bold text-on-surface">
              How Home Next works (Key features)
            </h3>
            <div className="flex flex-col gap-sm">
              <div className="p-sm bg-surface-page rounded-sm border border-outline flex flex-col gap-xs">
                <p className="font-label text-label-lg text-on-surface">
                  1. AI Home Passport (Last-job memory)
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  Paste a receipt line and optionally type or speak a short note (supports <strong>Hindi, Hinglish &amp; English</strong>). Gemini writes a plain record of <em>What was covered</em>, <em>Watch for in the first week</em>, and <em>Not included</em>—strictly grounded in your inputs, with a labelled template fallback if AI fails.
                </p>
              </div>

              <div className="p-sm bg-surface-page rounded-sm border border-outline flex flex-col gap-xs">
                <p className="font-label text-label-lg text-on-surface">
                  2. Home Care Agent + Messages SMS
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  Reads 5 read-only tools (history, known items, cadence, season, caps) and suggests <strong>at most one</strong> next service—shown as one Home card and a <strong>Messages</strong> notification. Fires only on 6 real triggers: <em>Season window</em> (AC/Geyser/Pest), <em>Overdue</em> (RO/appliances), <em>Life event</em> (move-in/lease end), <em>Follow-on</em> (after deep clean), <em>Regular interval</em>, and <em>Salon repeat</em> (from your own booking gap).
                </p>
              </div>

              <div className="p-sm bg-surface-page rounded-sm border border-outline flex flex-col gap-xs">
                <p className="font-label text-label-lg text-on-surface">
                  3. Zero-Form Learning &amp; Improve Reminders
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  No onboarding forms. The app learns from one-tap seasonal questions, appliance pills at the bottom of every Passport (<code>+ RO Purifier</code>, <code>+ Washing Machine</code>), and an optional <strong>My home → Improve reminders</strong> screen for city, pets/allergies, or a move-in/lease change.
                </p>
              </div>

              <div className="p-sm bg-surface-page rounded-sm border border-outline flex flex-col gap-xs">
                <p className="font-label text-label-lg text-on-surface">
                  4. Full Customer Control
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  Every reminder lets you tap <strong>Why am I seeing this?</strong> (plain reason + trigger), <strong>Book again</strong>, <strong>Yes, all fine</strong> (resets healthy baseline and starts a ~2-month quiet period), or <strong>Not relevant</strong> (mutes that category permanently).
                </p>
              </div>
            </div>
          </section>

          {/* 3. Three Hypotheses */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-sm">
            <h3 className="font-title text-title-sm font-bold text-on-surface">
              Three hypotheses tested via Holdout
            </h3>
            <div className="flex flex-col gap-sm font-body text-body-md">
              <div className="p-sm bg-surface-page rounded-sm border border-outline">
                <p className="font-semibold text-on-surface">H1 · Top-of-mind timing</p>
                <p className="font-caption text-on-surface-variant">
                  A rare, trigger-backed Home card and SMS brings the app to mind right when a real need arises.
                </p>
              </div>
              <div className="p-sm bg-surface-page rounded-sm border border-outline">
                <p className="font-semibold text-on-surface">H2 · Clear next step</p>
                <p className="font-caption text-on-surface-variant">
                  Names one specific service and plain timing (a month or season)—never raw day counts.
                </p>
              </div>
              <div className="p-sm bg-surface-page rounded-sm border border-outline">
                <p className="font-semibold text-on-surface">H3 · Last-job memory</p>
                <p className="font-caption text-on-surface-variant">
                  The AI Home Passport turns a plain receipt line + optional note into a readable record.
                </p>
              </div>
            </div>
          </section>

          {/* 4. Non-negotiable Guardrails */}
          <section className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-sm">
            <h3 className="font-title text-title-sm font-bold text-on-surface">
              Non-negotiable guardrails (12 code checks)
            </h3>
            <ul className="list-disc pl-lg flex flex-col gap-xs font-caption text-caption text-on-surface-variant">
              <li><strong>Customer-side only:</strong> No discounts, coupons, memberships, or professional-authored notes.</li>
              <li><strong>Rarity caps:</strong> Max 3 home nudges, 2 salon nudges, and 4 total per rolling 90 days.</li>
              <li><strong>Reactive blocklist:</strong> Electrician, plumber, and carpenter are never nudged.</li>
              <li><strong>Zero-form learning:</strong> Every question is one tap and skippable; works with zero answers.</li>
              <li><strong>No day counts in customer copy:</strong> Always uses months, weeks, or seasons in the app.</li>
            </ul>
          </section>
        </div>
      )}

      {/* Subtle Concept Prototype Footer */}
      <p className="font-caption text-[12px] text-on-surface-variant pt-xs">
        Concept prototype · Customer-side only (no discounts, coupons, or upsells). Powered by React, PostgreSQL (Neon), and Google Gemini.
      </p>
    </aside>
  );
}
