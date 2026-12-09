import React from 'react';

export function StatusBar() {
  return (
    <div className="h-7 px-lg bg-surface flex items-center justify-between text-on-surface shrink-0">
      <span className="font-caption text-caption-medium tabular-nums">9:30</span>
      <div className="flex items-center gap-xs text-on-surface" aria-hidden="true">
        <span className="material-symbols-outlined text-[15px]">signal_cellular_alt</span>
        <span className="material-symbols-outlined text-[15px]">wifi</span>
        <span className="material-symbols-outlined text-[15px]">battery_full</span>
      </div>
    </div>
  );
}

export function BottomNav({ activeTab, onSelectTab }) {
  const tabs = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'services', label: 'Services', icon: 'handyman' },
    { id: 'bookings', label: 'Bookings', icon: 'calendar_today' },
    { id: 'my_home', label: 'My home', icon: 'verified_user' }
  ];

  return (
    <div className="sticky bottom-0 z-20 bg-surface border-t border-outline shadow-[0_-2px_10px_rgba(17,17,17,0.06)] shrink-0">
      <nav aria-label="Primary navigation" className="h-[64px] grid grid-cols-4 items-center">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-xs transition-colors ${
                active ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[22px] ${active ? 'icon-filled' : ''}`}
                aria-hidden="true"
              >
                {tab.icon}
              </span>
              <span className={active ? 'font-caption text-caption-medium' : 'font-caption text-caption'}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
