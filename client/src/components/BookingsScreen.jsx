import React, { useState, useEffect, useRef } from 'react';

function getSpeechRecognition() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function formatSalonGap(salonDays) {
  if (!salonDays || salonDays.length === 0) {
    return 'No salon bookings logged yet.';
  }
  if (salonDays.length === 1) {
    return 'Logged: 1 booking. Add one more so we can learn your usual gap.';
  }
  const sorted = [...salonDays].sort((a, b) => a - b);
  const gaps = [];
  for (let i = 1; i < sorted.length; i++) {
    const g = sorted[i] - sorted[i - 1];
    if (g > 0) gaps.push(g);
  }
  if (!gaps.length) {
    return `Logged: ${salonDays.length} bookings.`;
  }
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  const medianDays = gaps.length % 2 === 0 ? Math.round((gaps[mid - 1] + gaps[mid]) / 2) : gaps[mid];
  const weeks = Math.max(1, Math.round(medianDays / 7));
  return `Logged: ${salonDays.length} bookings. Usual gap about ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.`;
}

export function BookingsScreen({
  data,
  busy,
  onCreatePassport,
  onViewPassport,
  onLogSalon
}) {
  const { state, reference } = data;
  const services = reference.passportServices || Object.keys(reference.std || {});
  const [selectedService, setSelectedService] = useState(services[0] || 'AC service');
  const [receipt, setReceipt] = useState(
    reference.std?.[services[0] || 'AC service']?.sampleReceipt || 'Foam-jet AC service, 1 split AC'
  );
  const [note, setNote] = useState('');
  const [inputMode, setInputMode] = useState('typed');
  const [generating, setGenerating] = useState(false);

  // FR-7 Voice Dictation state (supports English, Hinglish, and Hindi)
  const SpeechRec = getSpeechRecognition();
  const [voiceLang, setVoiceLang] = useState('hi-IN'); // 'hi-IN' catches Hindi & Hinglish; 'en-IN' catches Indian English & Hinglish
  const [listening, setListening] = useState(false);
  const [partialText, setPartialText] = useState('');
  const [micError, setMicError] = useState('');
  const recRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleServiceChange = (svc) => {
    setSelectedService(svc);
    const sample = reference.std?.[svc]?.sampleReceipt || '';
    setReceipt(sample);
  };

  const toggleVoice = () => {
    if (!SpeechRec) return;
    setMicError('');
    if (listening && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      setPartialText('');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 3;

      rec.onstart = () => {
        setListening(true);
        setPartialText('');
      };

      rec.onresult = (event) => {
        let interim = '';
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalChunk += t;
          else interim += t;
        }
        setPartialText(interim);
        if (finalChunk.trim()) {
          setNote((prev) => {
            const combined = prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim();
            return combined.slice(0, 200);
          });
          setInputMode('voice');
        }
      };

      rec.onerror = (event) => {
        setListening(false);
        setPartialText('');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicError('Microphone access was declined. You can still type your note below.');
        } else if (event.error === 'no-speech') {
          setMicError('No speech detected. Tap the mic and speak in Hindi, Hinglish, or English.');
        } else if (event.error === 'network') {
          setMicError('Speech service needs an internet connection. Typing still works.');
        } else {
          setMicError('Could not hear clearly. Please try again or type your note.');
        }
      };

      rec.onend = () => {
        setListening(false);
        setPartialText('');
      };

      recRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setMicError('Microphone is unavailable right now. Typing still works.');
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (generating || busy) return;
    setGenerating(true);
    try {
      const created = await onCreatePassport({
        category: selectedService,
        receipt: receipt.trim() || reference.std?.[selectedService]?.sampleReceipt || selectedService,
        note: note.trim().slice(0, 200),
        inputMode
      });
      if (created) {
        setNote('');
        setInputMode('typed');
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="bg-surface px-lg h-[56px] border-b border-outline flex items-center shrink-0">
        <h1 className="font-title text-title-lg font-bold text-on-surface">Bookings</h1>
      </header>

      <main className="px-lg py-lg flex flex-col gap-lg pb-12">
        {/* Card 1: Add your last service */}
        <section aria-labelledby="add-last-heading">
          <form
            onSubmit={handleGenerate}
            className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md"
          >
            <div className="flex flex-col gap-xs">
              <h2 id="add-last-heading" className="font-title text-title-sm font-bold text-on-surface">
                Add your last service
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Paste your order receipt line and, if you like, one line about what happened. Nothing is needed from the professional.
              </p>
            </div>

            <div className="flex flex-col gap-md">
              {/* Service Dropdown */}
              <div className="flex flex-col gap-xs">
                <label htmlFor="service-select" className="font-caption text-caption-medium text-on-surface">
                  Service
                </label>
                <select
                  id="service-select"
                  value={selectedService}
                  onChange={(e) => handleServiceChange(e.target.value)}
                  className="w-full h-[48px] px-md bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  {services.map((svc) => (
                    <option key={svc} value={svc}>
                      {svc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Receipt line */}
              <div className="flex flex-col gap-xs">
                <label htmlFor="receipt-line" className="font-caption text-caption-medium text-on-surface">
                  Receipt line
                </label>
                <textarea
                  id="receipt-line"
                  rows={2}
                  value={receipt}
                  onChange={(e) => setReceipt(e.target.value)}
                  className="w-full min-h-[48px] px-md py-sm bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              {/* One-line note with optional Voice Mic (FR-7: supports Hindi, Hinglish & English) */}
              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-sm">
                  <label htmlFor="note-input" className="font-caption text-caption-medium text-on-surface">
                    One-line note (optional)
                  </label>
                  {SpeechRec && (
                    <div className="inline-flex items-center rounded-full border border-outline bg-surface-page p-[2px]">
                      <button
                        type="button"
                        onClick={() => setVoiceLang('hi-IN')}
                        className={`px-sm py-[2px] rounded-full font-caption text-[11px] font-medium transition-colors ${
                          voiceLang === 'hi-IN'
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        हिन्दी / Hinglish
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoiceLang('en-IN')}
                        className={`px-sm py-[2px] rounded-full font-caption text-[11px] font-medium transition-colors ${
                          voiceLang === 'en-IN'
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        English
                      </button>
                    </div>
                  )}
                </div>
                <div className="relative flex items-center">
                  <input
                    id="note-input"
                    type="text"
                    maxLength={200}
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value.slice(0, 200));
                      setInputMode('typed');
                    }}
                    placeholder={
                      SpeechRec
                        ? 'Type or speak (Hindi, Hinglish, English)'
                        : 'One-line note (optional)'
                    }
                    className={`w-full h-[48px] pl-md ${
                      SpeechRec ? 'pr-[56px]' : 'pr-md'
                    } bg-surface border border-outline rounded-md font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none`}
                  />
                  {SpeechRec && (
                    <button
                      type="button"
                      onClick={toggleVoice}
                      aria-label={listening ? 'Stop voice note' : 'Speak your note'}
                      className={`absolute right-xs w-10 h-10 rounded-full border inline-flex items-center justify-center transition-colors ${
                        listening
                          ? 'bg-primary text-on-primary border-primary animate-pulse'
                          : 'bg-surface border-primary text-primary hover:bg-primary-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {listening ? 'stop' : 'mic'}
                      </span>
                    </button>
                  )}
                </div>

                {listening && (
                  <p className="font-caption text-caption-medium text-primary">
                    Listening ({voiceLang === 'hi-IN' ? 'हिन्दी / Hinglish' : 'English'})…{' '}
                    {partialText ? `"${partialText}"` : 'Speak a short note'}
                  </p>
                )}
                {micError && (
                  <p className="font-caption text-caption text-error">{micError}</p>
                )}

                <div className="flex items-start justify-between gap-sm">
                  <p className="font-caption text-caption text-on-surface-variant">
                    Your note is used only to write your Home Passport. No audio is stored.
                  </p>
                  <span className="font-caption text-caption text-on-surface-variant tabular-nums shrink-0">
                    {note.length} / 200
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={generating || busy}
                className="w-full min-h-[48px] px-lg bg-primary text-on-primary rounded-md font-label text-label-lg inline-flex items-center justify-center gap-sm hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                {generating ? (
                  <>
                    <span className="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">
                      progress_activity
                    </span>
                    <span>Writing Home Passport…</span>
                  </>
                ) : (
                  <span>Generate Home Passport</span>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Existing Home Passports */}
        {(state.passports || []).length > 0 && (
          <section aria-label="Your Home Passports" className="flex flex-col gap-md">
            {(state.passports || []).map((pp) => (
              <article
                key={pp.id}
                className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md"
              >
                <div className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    <span className="material-symbols-outlined text-[20px] text-primary shrink-0" aria-hidden="true">
                      assignment
                    </span>
                    <h2 className="font-title text-title-sm font-bold text-on-surface truncate">
                      {pp.name} Passport
                    </h2>
                  </div>
                  <span
                    className={`px-sm py-xs rounded-full font-caption text-caption-medium shrink-0 ${
                      pp.src === 'ai' || pp.src === 'gemini'
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : pp.src === 'template'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-surface-page border border-outline text-on-surface-variant'
                    }`}
                  >
                    {pp.src === 'ai' || pp.src === 'gemini' ? 'AI-written' : pp.src === 'template' ? 'Template' : 'Sample'}
                  </span>
                </div>

                <p className="font-body text-body-md text-on-surface-variant">
                  Covered: {(pp.done || []).slice(0, 2).join(', ')}. Next due: {pp.nextDueText || 'Around next season'}.
                </p>

                <button
                  type="button"
                  onClick={() => onViewPassport(pp.id)}
                  className="w-full min-h-[44px] px-lg bg-primary text-on-primary rounded-md font-label text-label-lg inline-flex items-center justify-center hover:opacity-95"
                >
                  View Home Passport
                </button>
              </article>
            ))}
          </section>
        )}

        {/* Card 3: Salon history (optional) — FR-11 */}
        <section aria-labelledby="salon-heading">
          <article className="bg-surface border border-outline rounded-md p-lg flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <h2 id="salon-heading" className="font-title text-title-sm font-bold text-on-surface">
                Salon history (optional)
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Salon reminders use only your own bookings. We need at least 2 to guess your usual gap. No Passport is made for salon.
              </p>
            </div>

            <p className="font-body text-body-md text-on-surface">
              {formatSalonGap(state.salonDays)}
            </p>

            <div className="flex flex-wrap items-center gap-sm">
              <button
                type="button"
                disabled={busy}
                onClick={() => onLogSalon('today')}
                className="min-h-[44px] px-md bg-surface border border-outline rounded-md font-label text-label-lg text-primary hover:border-primary transition-colors"
              >
                Log one today
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onLogSalon('4weeks')}
                className="min-h-[44px] px-md bg-surface border border-outline rounded-md font-label text-label-lg text-primary hover:border-primary transition-colors"
              >
                Log one 4 weeks ago
              </button>
              <button
                type="button"
                disabled={busy || (state.salonDays || []).length === 0}
                onClick={() => onLogSalon('clear')}
                className="min-h-[44px] px-md bg-surface border border-outline rounded-md font-label text-label-lg text-on-surface-variant hover:border-primary disabled:opacity-40 transition-colors"
              >
                Clear
              </button>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
}
