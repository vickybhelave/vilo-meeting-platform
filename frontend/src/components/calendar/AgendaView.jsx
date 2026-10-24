import React, { useMemo } from 'react';
import {
  Calendar,
  Clock,
  Video,
  Users,
  Copy,
  Check,
  ExternalLink,
  ChevronRight,
  Shield,
  Lock,
  Repeat,
  Target,
  CheckSquare,
  Moon,
  MapPin,
  Flag,
} from 'lucide-react';
import { formatTimeRange } from '../../utils/calendarLayout.js';
import UserAvatar from '../UserAvatar.jsx';

export const AgendaView = ({
  events = [],
  selectedDate,
  onSelectEvent,
  onSelectDate,
}) => {
  const [copiedId, setCopiedId] = React.useState(null);

  // Filter and sort events chronologically starting around selected date or all upcoming
  const groupedEvents = useMemo(() => {
    // Sort all events by start time
    const sorted = [...events].sort((a, b) => {
      const da = new Date(a.scheduledDate || a.startTime || 0).getTime();
      const db = new Date(b.scheduledDate || b.startTime || 0).getTime();
      return da - db;
    });

    const groups = new Map();

    sorted.forEach((event) => {
      const d = new Date(event.scheduledDate || event.startTime);
      if (isNaN(d.getTime())) return;
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!groups.has(dateKey)) {
        groups.set(dateKey, {
          date: d,
          events: [],
        });
      }
      groups.get(dateKey).events.push(event);
    });

    return Array.from(groups.values()).sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );
  }, [events]);

  const handleCopyLink = (e, event) => {
    e.stopPropagation();
    const code = event.meetingId || event.meetingCode;
    const link = `${window.location.origin}/meet/${code}`;
    navigator.clipboard.writeText(link);
    setCopiedId(event._id || event.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleJoin = (e, event) => {
    e.stopPropagation();
    const code = event.meetingId || event.meetingCode;
    window.location.href = `/meet/${code}`;
  };

  const today = new Date();
  const isToday = (d) =>
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();

  if (groupedEvents.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-50 dark:bg-slate-950/50">
        <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
          <Calendar className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
          No scheduled items
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm text-center">
          You don't have any items on your schedule. Click the "+ Create" button to schedule meetings, goals, tasks, events, or focus time.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950/40 p-4 sm:p-6 lg:p-8 space-y-6">
      {groupedEvents.map((group) => {
        const d = group.date;
        const dayToday = isToday(d);
        const dayLabel = d.toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });

        return (
          <div key={dayLabel} className="space-y-3">
            {/* Date Group Header */}
            <div className="flex items-center gap-3">
              <span
                className={`text-sm font-bold uppercase tracking-wider ${
                  dayToday
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {dayLabel}
              </span>
              {dayToday && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  Today
                </span>
              )}
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Events for this day */}
            <div className="grid grid-cols-1 gap-2.5">
              {group.events.map((event) => {
                const eventType = event.eventType || 'meeting';
                const isBusySlot = event.isBusyOnly || event.privacy === 'busy_only' || eventType === 'busy';
                const isCancelled = event.status === 'cancelled';
                const isCompleted = event.status === 'completed' || event.taskStatus === 'completed' || event.goalStatus === 'completed';
                const isOngoing = event.status === 'ongoing' || event.status === 'active';

                const isOnlineMeeting =
                  !isBusySlot &&
                  (eventType === 'meeting' || (eventType === 'event' && event.hasVideoMeeting) || eventType === 'booking') &&
                  Boolean(event.meetingUrl || event.meetingId);

                const timeString = formatTimeRange(
                  event.scheduledDate || event.startTime,
                  event.durationMinutes || 60
                );

                return (
                  <div
                    key={event._id || event.id || event.meetingId || event.meetingCode}
                    onClick={() => onSelectEvent(event)}
                    className={`group relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border transition-all cursor-pointer shadow-xs hover:shadow-md ${
                      isCancelled
                        ? 'border-rose-200/60 dark:border-rose-900/40 opacity-75'
                        : isOngoing
                        ? 'border-emerald-500/50 bg-emerald-50/10 dark:bg-emerald-950/10 ring-1 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500'
                    }`}
                  >
                    {/* Left vertical color pill */}
                    <div
                      className="absolute left-0 top-3 bottom-3 w-1.5 rounded-r-full"
                      style={{ backgroundColor: event.color || '#3b82f6' }}
                    />

                    {/* Main details */}
                    <div className="flex-1 min-w-0 pl-2">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-blue-500" />
                          {timeString}
                        </span>
                        <span className="text-xs text-slate-400">
                          ({event.durationMinutes || 60}m)
                        </span>

                        {/* Type Badges */}
                        {eventType === 'goal' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                            <Target className="w-2.5 h-2.5" />
                            Goal {event.progress !== undefined ? `(${event.progress}%)` : ''}
                          </span>
                        )}

                        {eventType === 'task' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                            <CheckSquare className="w-2.5 h-2.5" />
                            Task
                            {event.priority ? ` • ${event.priority}` : ''}
                          </span>
                        )}

                        {eventType === 'event' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300">
                            <Calendar className="w-2.5 h-2.5" />
                            Event
                          </span>
                        )}

                        {eventType === 'focus' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300">
                            <Moon className="w-2.5 h-2.5" />
                            Focus Time
                          </span>
                        )}

                        {isOngoing && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Live Now
                          </span>
                        )}

                        {isCancelled && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300">
                            Cancelled
                          </span>
                        )}

                        {isCompleted && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            Completed
                          </span>
                        )}

                        {isBusySlot && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300">
                            <Lock className="w-2.5 h-2.5" />
                            Busy Slot
                          </span>
                        )}

                        {(event.isRecurring || event.seriesId) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/40">
                            <Repeat className="w-2.5 h-2.5" />
                            Recurring
                          </span>
                        )}
                      </div>

                      <h3 className={`text-base font-bold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors ${
                        event.taskStatus === 'completed' ? 'line-through text-slate-400 dark:text-slate-500' : ''
                      }`}>
                        {isBusySlot ? 'Busy (Private Event)' : event.title || 'Untitled'}
                      </h3>

                      {!isBusySlot && event.location && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" />
                          <span>{event.location}</span>
                        </p>
                      )}

                      {!isBusySlot && event.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {event.description}
                        </p>
                      )}

                      {/* Organizer & attendees */}
                      {!isBusySlot && (
                        <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 dark:text-slate-400">
                          {event.hostName && (
                            <span className="flex items-center gap-1">
                              <span className="font-medium text-slate-700 dark:text-slate-300">Host:</span>{' '}
                              {event.hostName}
                            </span>
                          )}
                          {event.participants?.length > 0 && (
                            <span className="flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-slate-400" />
                              {event.participants.length} attendee{event.participants.length !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions: JOIN ONLY SHOWN FOR ONLINE MEETINGS */}
                    {!isBusySlot && (
                      <div className="flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800 shrink-0">
                        {isOnlineMeeting && (event.meetingId || event.meetingCode) && (
                          <button
                            type="button"
                            onClick={(e) => handleCopyLink(e, event)}
                            title="Copy Meeting Link"
                            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            {copiedId === (event._id || event.id) ? (
                              <Check className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        )}

                        {isOnlineMeeting && (event.meetingId || event.meetingCode) && !isCancelled && (
                          <button
                            type="button"
                            onClick={(e) => handleJoin(e, event)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-xs transition cursor-pointer"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Join
                          </button>
                        )}

                        <div className="text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 p-1">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default AgendaView;
