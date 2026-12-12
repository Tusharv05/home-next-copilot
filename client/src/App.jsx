import React, { useEffect, useState, useCallback } from 'react';
import { api } from './api.js';
import { StatusBar, BottomNav } from './components/Chrome.jsx';
import { HomeScreen } from './components/HomeScreen.jsx';
import { BookingsScreen } from './components/BookingsScreen.jsx';
import { PassportScreen } from './components/PassportScreen.jsx';
import { MyHomeScreen } from './components/MyHomeScreen.jsx';
import { ImproveRemindersScreen } from './components/ImproveRemindersScreen.jsx';
import { SearchScreen } from './components/SearchScreen.jsx';
import { ServicesScreen } from './components/ServicesScreen.jsx';
import { ReviewerPanel } from './components/ReviewerPanel.jsx';
import { MessageNotificationBanner } from './components/MessageNotificationBanner.jsx';

export default function App() {
  const [data, setData] = useState(null);
  const [reviewerDetails, setReviewerDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [notifVisible, setNotifVisible] = useState(false);
  const [notifMessage, setNotifMessage] = useState(null);

  // Phone navigation state
  const [screen, setScreen] = useState('home'); // home | search | services | bookings | passport | my_home | improve
  const [activePassportId, setActivePassportId] = useState(null);
  const [selectedServiceCategory, setSelectedServiceCategory] = useState('AC service');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }, []);

  const loadState = useCallback(async () => {
    try {
      setError('');
      const payload = await api.getState();
      setData(payload);
    } catch (err) {
      setError(err.message || 'Failed to connect to Home Next API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Hide any open SMS preview if holdout is turned on (never auto-pop on unrelated actions)
  useEffect(() => {
    if (data?.state?.holdout) {
      setNotifVisible(false);
    }
  }, [data?.state?.holdout]);

  const loadReviewerDetails = useCallback(async () => {
    try {
      const payload = await api.getReviewerState();
      if (payload?.reviewer) setReviewerDetails(payload.reviewer);
    } catch {
      // non-fatal
    }
  }, []);

  const withAction = async (fn, successMsg, optimisticUpdater = null) => {
    if (optimisticUpdater) {
      setData((prev) => (prev ? optimisticUpdater(prev) : prev));
    }
    setBusy(true);
    setError('');
    try {
      const payload = await fn();
      setData(payload);
      if (payload?.reviewer) setReviewerDetails(payload.reviewer);
      if (successMsg) showToast(successMsg);
      return payload;
    } catch (err) {
      // Friendly 429 rate-limit response still carries template fallback state
      if (err.status === 429 && err.payload?.state) {
        setData(err.payload);
        if (err.payload.reviewer) setReviewerDetails(err.payload.reviewer);
        showToast(err.message || 'AI limit reached; template used.');
        return err.payload;
      }
      showToast(err.message || 'Something went wrong.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-lg">
        <div className="bg-surface border border-outline rounded-md p-xl flex items-center gap-md">
          <span className="material-symbols-outlined text-primary animate-spin">progress_activity</span>
          <span className="font-body text-body-md">Loading Home Next Copilot…</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-lg">
        <div className="bg-surface border border-outline rounded-md p-xl max-w-md flex flex-col gap-md">
          <h1 className="font-title text-title-md text-error">Could not reach API</h1>
          <p className="font-body text-body-md text-on-surface-variant">{error}</p>
          <button
            type="button"
            onClick={loadState}
            className="min-h-[44px] bg-primary text-on-primary rounded-md font-label text-label-lg"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const activePassport = (data.state.passports || []).find((p) => p.id === activePassportId) ||
    (data.state.passports || [])[0];

  const showBottomNav = ['home', 'bookings', 'my_home'].includes(screen);

  return (
    <div className="min-h-screen bg-[#F3F5F8] py-xl px-md lg:px-2xl flex flex-col lg:flex-row items-start justify-center gap-2xl max-w-[1040px] mx-auto">
      {/* Sleek Dark-Bezel Mobile Phone Frame matching SIP Story showcase + Stitch 360x800 shell */}
      <div className="w-full max-w-[376px] h-[816px] mx-auto lg:mx-0 bg-surface-page border-[8px] border-[#1B2230] rounded-[36px] shadow-[0_20px_50px_rgba(17,24,39,0.14)] overflow-hidden flex flex-col relative shrink-0">
        <StatusBar />

        {/* Mobile OS Messages Notification Banner */}
        <MessageNotificationBanner
          message={notifMessage}
          visible={notifVisible && !data.state.holdout}
          onOpen={() => {
            setNotifVisible(false);
            setScreen('home');
          }}
          onDismiss={() => setNotifVisible(false)}
        />

        <div className="flex-1 overflow-y-auto phone-scroll flex flex-col">
          {screen === 'home' && (
            <HomeScreen
              data={data}
              busy={busy}
              onNavigate={(target) => setScreen(target)}
              onOpenSearch={() => setScreen('search')}
              onOpenService={(cat) => {
                setSelectedServiceCategory(cat);
                setScreen('services');
              }}
              onNudgeFeedback={(fb) =>
                withAction(
                  () => api.nudgeFeedback(fb),
                  fb.action === 'ok'
                    ? 'Logged as healthy. We will stay quiet about this for a while.'
                    : 'Noted. We will not suggest this again.',
                  (prev) => ({
                    ...prev,
                    state: {
                      ...prev.state,
                      agent: { ...prev.state.agent, decision: { action: 'hold', reason: 'Updated.' } }
                    }
                  })
                )
              }
              onAnswerQuestion={(ans) =>
                withAction(
                  () => api.answerQuestion(ans),
                  'Got it. Reminders updated.',
                  (prev) => ({
                    ...prev,
                    computed: { ...prev.computed, activeQuestion: null }
                  })
                )
              }
            />
          )}

          {screen === 'search' && (
            <SearchScreen
              data={data}
              onBack={() => setScreen('home')}
              onSelectService={(cat) => {
                setSelectedServiceCategory(cat);
                setScreen('services');
              }}
            />
          )}

          {screen === 'services' && (
            <ServicesScreen
              category={selectedServiceCategory}
              city={data.state.profile?.city}
              onBack={() => setScreen('home')}
              onGoMyHome={() => setScreen('my_home')}
              onConfirmBooking={async (cat) => {
                await withAction(
                  () => api.nudgeFeedback({ action: 'booked', category: cat }),
                  `Demo: ${cat} marked as booked in this prototype. Baseline updated.`
                );
              }}
            />
          )}

          {screen === 'bookings' && (
            <BookingsScreen
              data={data}
              busy={busy}
              onCreatePassport={async (payload) => {
                const res = await withAction(
                  () => api.createPassport(payload),
                  'Home Passport saved.'
                );
                if (res?.createdPassport) {
                  setActivePassportId(res.createdPassport.id);
                  setScreen('passport');
                  return res.createdPassport;
                }
                return null;
              }}
              onViewPassport={(id) => {
                setActivePassportId(id);
                setScreen('passport');
              }}
              onLogSalon={(action) =>
                withAction(
                  () => api.logSalon(action),
                  action === 'clear' ? 'Salon history cleared.' : 'Salon booking logged.'
                )
              }
            />
          )}

          {screen === 'passport' && (
            <PassportScreen
              data={data}
              passport={activePassport}
              busy={busy}
              onBack={() => setScreen('bookings')}
              onToggleReminder={(id, enabled) =>
                withAction(
                  () => api.togglePassportReminder(id, enabled),
                  enabled ? 'Reminder turned on.' : 'Reminder paused.'
                )
              }
              onTogglePill={(itemKey) =>
                withAction(
                  () => api.togglePill(itemKey),
                  'Home appliances updated.',
                  (prev) => ({
                    ...prev,
                    state: {
                      ...prev.state,
                      profile: {
                        ...prev.state.profile,
                        items: {
                          ...prev.state.profile.items,
                          [itemKey]: prev.state.profile.items?.[itemKey] === true ? undefined : true
                        }
                      }
                    }
                  })
                )
              }
              onAddToCalendar={(pp) =>
                showToast(`Calendar reminder noted for ${pp.name} (${pp.nextDueText}).`)
              }
              onGoMyHome={() => setScreen('my_home')}
            />
          )}

          {screen === 'my_home' && (
            <MyHomeScreen
              data={data}
              onNavigate={(target) => setScreen(target)}
              onViewPassport={(id) => {
                setActivePassportId(id);
                setScreen('passport');
              }}
            />
          )}

          {screen === 'improve' && (
            <ImproveRemindersScreen
              data={data}
              busy={busy}
              onBack={() => setScreen('my_home')}
              onSave={async (profilePayload) => {
                const ok = await withAction(
                  () => api.saveProfile(profilePayload),
                  'Preferences saved.'
                );
                if (ok) setScreen('my_home');
              }}
            />
          )}
        </div>

        {/* Dark Toast Frame matching my_home/code.html */}
        {toast && (
          <div className="absolute left-lg right-lg bottom-[76px] z-30 pointer-events-none">
            <div
              role="status"
              className="bg-on-surface text-on-primary rounded-md px-lg py-md shadow-[0_4px_12px_rgba(17,17,17,0.18)]"
            >
              <p className="font-caption text-caption-medium text-on-primary">{toast}</p>
            </div>
          </div>
        )}

        {showBottomNav && (
          <BottomNav
            activeTab={screen}
            onSelectTab={(tab) => {
              if (tab === 'services') {
                setSelectedServiceCategory('AC service');
                setScreen('services');
              } else {
                setScreen(tab);
              }
            }}
          />
        )}
      </div>

      {/* Reviewer Side Panel */}
      <ReviewerPanel
        data={data}
        reviewerDetails={reviewerDetails}
        busy={busy}
        onOpenCheckedTab={loadReviewerDetails}
        onReviewerAction={async (payload) => {
          const res = await withAction(() => api.reviewerAction(payload));
          if (
            res &&
            [
              'reset',
              'sample',
              'sample_ro',
              'sample_salon',
              'sample_bathroom',
              'sample_follow_on',
              'sample_reminder',
              'advance',
              'season'
            ].includes(payload.action)
          ) {
            setNotifVisible(false);
            setScreen('home');
          }
        }}
        onRunAgent={() => withAction(() => api.runAgent(), 'Home Care Agent run complete.')}
        onPreviewNotification={() => {
          if (data.state.holdout) {
            showToast('Holdout control arm is ON — notifications are suppressed.');
            return;
          }
          const dec = data.state.agent?.decision;
          const msg =
            dec && dec.action === 'nudge'
              ? { title: dec.title, body: dec.body }
              : {
                  title: 'Planning an air conditioner service?',
                  body: 'Summer is close. Planning to get your air conditioner serviced before it hits?'
                };
          setNotifVisible(false);
          setTimeout(() => {
            setNotifMessage(msg);
            setNotifVisible(true);
          }, 30);
        }}
      />
    </div>
  );
}
