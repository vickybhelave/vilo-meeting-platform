import React, { useEffect } from 'react';
import { UserPlus, UserMinus, Hand, X } from 'lucide-react';

export const MeetingActivityToasts = ({ notifications = [], onDismiss }) => {
  useEffect(() => {
    if (notifications.length === 0) return;

    // Auto-dismiss the oldest notification after 4.2 seconds
    const timer = setTimeout(() => {
      if (notifications.length > 0 && onDismiss) {
        onDismiss(notifications[0].id);
      }
    }, 4200);

    return () => clearTimeout(timer);
  }, [notifications, onDismiss]);

  if (notifications.length === 0) return null;

  return (
    <div className="fixed bottom-20 left-4 z-40 flex flex-col gap-2 max-w-sm pointer-events-none select-none">
      {notifications.map((toast) => {
        let icon = null;
        let badgeBg = '';

        if (toast.type === 'join') {
          icon = <UserPlus className="w-4 h-4 text-emerald-400" />;
          badgeBg = 'bg-emerald-500/10 border-emerald-500/30';
        } else if (toast.type === 'leave') {
          icon = <UserMinus className="w-4 h-4 text-slate-400" />;
          badgeBg = 'bg-slate-700/50 border-white/10';
        } else if (toast.type === 'hand') {
          icon = <Hand className="w-4 h-4 text-blue-400" />;
          badgeBg = 'bg-blue-500/15 border-blue-500/30';
        }

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#28292a]/95 backdrop-blur-md border border-white/10 text-white shadow-2xl animate-slideUp text-xs font-medium"
          >
            <div className="flex items-center gap-2.5">
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center border ${badgeBg}`}>
                {icon}
              </div>
              <span className="text-slate-100">{toast.message}</span>
            </div>
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="w-5 h-5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default MeetingActivityToasts;
