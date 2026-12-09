import React from 'react';

export function MessageNotificationBanner({ message, visible, onOpen, onDismiss }) {
  if (!visible || !message) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="absolute top-[34px] left-md right-md z-50 animate-notif-drop"
    >
      <div className="bg-white/95 backdrop-blur-md border border-outline rounded-[18px] shadow-[0_12px_32px_rgba(17,24,39,0.22)] p-md flex items-start gap-md">
        {/* Green Messages Icon matching reference */}
        <button
          type="button"
          onClick={onOpen}
          className="flex items-start gap-md flex-1 min-w-0 text-left"
        >
          <div className="w-10 h-10 rounded-[10px] bg-[#22C55E] text-white flex items-center justify-center shrink-0 mt-[2px] shadow-sm">
            <span className="material-symbols-outlined text-[22px] icon-filled" aria-hidden="true">
              mail
            </span>
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-[13px] leading-[18px] font-semibold text-on-surface">
                Messages
              </span>
              <span className="font-caption text-[11px] text-on-surface-variant shrink-0">
                now
              </span>
            </div>
            <p className="font-caption text-[10px] text-primary font-medium">
              Reviewer preview of the text we would send
            </p>
            <p className="font-body text-[13px] leading-[18px] text-on-surface">
              <span className="font-semibold">Home Next:</span> {message.title} {message.body}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="w-6 h-6 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-page shrink-0 -mt-xs -mr-xs"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            close
          </span>
        </button>
      </div>
    </div>
  );
}
