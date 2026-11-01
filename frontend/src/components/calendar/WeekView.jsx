import React, { useEffect, useRef, useState } from 'react';
import {
  getWeekDays,
  computeDayEventPositions,
  formatTimeRange,
  HOUR_HEIGHT,
} from '../../utils/calendarLayout.js';
import {
  Lock,
  Repeat,
  Video,
  Target,
  CheckSquare,
  Calendar as CalendarIcon,
  Moon,
} from 'lucide-react';

export const WeekView = ({
  selectedDate,
  events = [],
  onSelectEvent,
  onSelectDate,
  onCreateAtTime,
  firstDayOfWeek = 0,
  timezone = 'GMT+05:30',
}) => {
  const scrollContainerRef = useRef(null);
  const [currentMinutes, setCurrentMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });

  const getTypeDetails = (ev) => {
    const type = ev.eventType || 'meeting';
    const isTaskCompleted = type === 'task' && ev.taskStatus === 'completed';

    if (ev.isBusyOnly || type === 'busy') {
      return {
        icon: <Lock className="w-2.5 h-2.5 shrink-0" />,
        className: 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300',
      };
    }
    if (ev.status === 'cancelled') {
      return {
        icon: <Video className="w-2.5 h-2.5 shrink-0" />,
        className: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 line-through',
      };
    }
    if (ev.isShared) {
      return {
        icon: <Video className="w-2.5 h-2.5 shrink-0" />,
        className: 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100',
      };
    }

    switch (type) {
      case 'goal':
        return {
          icon: <Target className="w-2.5 h-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />,
          className: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-900 dark:text-emerald-200',
        };
      case 'task':
        return {
          icon: <CheckSquare className="w-2.5 h-2.5 shrink-0 text-indigo-600 dark:text-indigo-400" />,
          className: isTaskCompleted
            ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 line-through'
            : 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 text-indigo-900 dark:text-indigo-200',
        };
      case 'event':
        return {
          icon: <CalendarIcon className="w-2.5 h-2.5 shrink-0 text-amber-600 dark:text-amber-400" />,
          className: 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-900 dark:text-amber-200',
        };
      case 'focus':
        return {
          icon: <Moon className="w-2.5 h-2.5 shrink-0 text-purple-600 dark:text-purple-400" />,
          className: 'bg-purple-50 dark:bg-purple-950/50 border-purple-400 text-purple-900 dark:text-purple-200',
        };
      default:
        return {
          icon: <Video className="w-2.5 h-2.5 shrink-0 text-[#0284c7] dark:text-sky-300" />,
          className: 'bg-[#e8f0fe] dark:bg-sky-950/50 border border-[#0284c7] text-[#0284c7] dark:text-sky-200',
        };
    }
  };


  useEffect(() => {
    const update = () => {
      const n = new Date();
      setCurrentMinutes(n.getHours() * 60 + n.getMinutes());
    };
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 8 * HOUR_HEIGHT - 20;
    }
  }, [selectedDate]);

  const weekDays = getWeekDays(selectedDate, firstDayOfWeek);
  const now = new Date();

  const hours = Array.from({ length: 24 }).map((_, i) => {
    if (i === 0) return '12 AM';
    if (i < 12) return `${i} AM`;
    if (i === 12) return '12 PM';
    return `${i - 12} PM`;
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-900 overflow-x-auto overflow-y-hidden select-none">
      <div className="min-w-[580px] sm:min-w-full flex-1 flex flex-col h-full overflow-hidden">
        {/* 7-Day Header */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-10">
        <div className="w-14 sm:w-16 shrink-0 text-right pr-2 sm:pr-3 py-3">
          <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 font-mono">
            {timezone}
          </span>
        </div>

        <div className="flex-1 grid grid-cols-7 divide-x divide-slate-100 dark:divide-slate-800">
          {weekDays.map((d, idx) => {
            const isToday =
              now.getFullYear() === d.getFullYear() &&
              now.getMonth() === d.getMonth() &&
              now.getDate() === d.getDate();

            const isSelected =
              selectedDate.getFullYear() === d.getFullYear() &&
              selectedDate.getMonth() === d.getMonth() &&
              selectedDate.getDate() === d.getDate();

            const weekday = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
            const dayNum = d.getDate();

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectDate(d)}
                className="py-2 flex flex-col items-center hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
              >
                <span
                  className={`text-[11px] font-bold tracking-wider ${
                    isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {weekday}
                </span>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm mt-0.5 transition ${
                    isToday
                      ? 'bg-blue-600 text-white shadow-xs'
                      : isSelected
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {dayNum}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable 7-Column Time Grid */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto relative scroll-smooth"
      >
        <div className="flex relative" style={{ height: `${24 * HOUR_HEIGHT}px` }}>
          {/* Time Labels */}
          <div className="w-14 sm:w-16 shrink-0 text-right pr-2 sm:pr-3 select-none">
            {hours.map((label, idx) => {
              if (idx === 0) return <div key={idx} style={{ height: `${HOUR_HEIGHT}px` }} />;
              return (
                <div
                  key={idx}
                  className="relative text-[10px] font-semibold text-slate-400 dark:text-slate-500 -top-2.5 font-mono"
                  style={{ height: `${HOUR_HEIGHT}px` }}
                >
                  {label}
                </div>
              );
            })}
          </div>

          {/* 7 Columns Grid */}
          <div className="flex-1 grid grid-cols-7 divide-x divide-slate-100 dark:divide-slate-800 border-l border-slate-200 dark:border-slate-800">
            {weekDays.map((dayDate, dayIdx) => {
              const isToday =
                now.getFullYear() === dayDate.getFullYear() &&
                now.getMonth() === dayDate.getMonth() &&
                now.getDate() === dayDate.getDate();

              // Filter events belonging to this day
              const y = dayDate.getFullYear();
              const m = dayDate.getMonth();
              const d = dayDate.getDate();

              const dayEvents = events.filter((ev) => {
                if (ev.status === 'cancelled') return false;
                const s = new Date(ev.startTime || ev.startDateTime || ev.scheduledDate);
                return s.getFullYear() === y && s.getMonth() === m && s.getDate() === d;
              });

              const positioned = computeDayEventPositions(dayEvents, dayDate, HOUR_HEIGHT);

              return (
                <div key={dayIdx} className="relative h-full">
                  {/* Hour slots */}
                  {hours.map((_, hIdx) => {
                    const isPast = new Date(
                      dayDate.getFullYear(),
                      dayDate.getMonth(),
                      dayDate.getDate(),
                      hIdx,
                      59,
                      59,
                      999
                    ).getTime() < Date.now();

                    return (
                      <div
                        key={hIdx}
                        onClick={() => {
                          if (isPast) return;
                          onCreateAtTime(dayDate, hIdx);
                        }}
                        className={`border-b border-slate-100 dark:border-slate-800/80 transition ${
                          isPast
                            ? 'bg-slate-50/40 dark:bg-slate-950/40 cursor-not-allowed select-none'
                            : 'hover:bg-blue-50/20 dark:hover:bg-blue-950/20 cursor-pointer'
                        }`}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        title={isPast ? 'Past time slots cannot be booked' : `Click to schedule for ${dayDate.toLocaleDateString()} at ${hours[hIdx]}`}
                      />
                    );
                  })}

                  {/* Red Current Time Line if this column is today */}
                  {isToday && (
                    <div
                      className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                      style={{ top: `${(currentMinutes / 60) * HOUR_HEIGHT}px` }}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-red-600 -ml-1.5 shadow-xs ring-2 ring-white dark:ring-slate-900 shrink-0" />
                      <div className="h-[2px] bg-red-600 w-full" />
                    </div>
                  )}

                  {/* Rendered events */}
                  {positioned.map((ev) => {
                    const { icon, className } = getTypeDetails(ev);
                    const isBusy = ev.isBusyOnly || ev.eventType === 'busy';

                    return (
                      <div
                        key={ev._id || ev.meetingId || ev.meetingCode}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        style={{
                          top: `${ev.top}px`,
                          height: `${ev.height}px`,
                          left: `${ev.leftPercent}%`,
                          width: `${ev.widthPercent}%`,
                        }}
                        className={`absolute rounded-xl px-2 py-1 overflow-hidden transition shadow-2xs hover:shadow-md cursor-pointer border select-none ${className}`}
                        title={`${ev.title} (${formatTimeRange(ev.startTime, ev.endTime, ev.durationMinutes)})`}
                      >
                        <div className="flex items-center justify-between gap-1 leading-tight">
                          <span className="font-semibold text-[11px] truncate flex items-center gap-1.5">
                            {icon}
                            {(ev.isRecurring || ev.seriesId) && (
                              <Repeat className="w-2.5 h-2.5 shrink-0 opacity-80" />
                            )}
                            <span className="truncate">{ev.title}</span>
                          </span>
                          {isBusy && <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />}
                        </div>
                        {ev.height > 28 && (
                          <div className="text-[9.5px] font-medium opacity-90 truncate mt-0.5">
                            {formatTimeRange(ev.startTime, ev.endTime, ev.durationMinutes)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  </div>
);
};
