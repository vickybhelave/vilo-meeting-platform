import React, { useEffect, useRef, useState } from 'react';
import {
  computeDayEventPositions,
  formatTimeRange,
  HOUR_HEIGHT,
} from '../../utils/calendarLayout.js';
import { Video, Clock, Users, Shield, Lock } from 'lucide-react';

export const DayView = ({
  selectedDate,
  events = [],
  onSelectEvent,
  onCreateAtTime,
  timezone = 'GMT+05:30',
}) => {
  const scrollContainerRef = useRef(null);
  const [currentMinutes, setCurrentMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });

  // Update current time line every 30 seconds
  useEffect(() => {
    const update = () => {
      const n = new Date();
      setCurrentMinutes(n.getHours() * 60 + n.getMinutes());
    };
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, []);

  // Scroll to 8 AM on initial render or date change
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 8 * HOUR_HEIGHT - 20;
    }
  }, [selectedDate]);

  const now = new Date();
  const isToday =
    now.getFullYear() === selectedDate.getFullYear() &&
    now.getMonth() === selectedDate.getMonth() &&
    now.getDate() === selectedDate.getDate();

  // Layout events with side-by-side overlapping support (strictly for selectedDate)
  const positionedEvents = React.useMemo(() => {
    return computeDayEventPositions(events, selectedDate, HOUR_HEIGHT);
  }, [events, selectedDate]);

  // Hours 0 to 23
  const hours = Array.from({ length: 24 }).map((_, i) => {
    if (i === 0) return '12 AM';
    if (i < 12) return `${i} AM`;
    if (i === 12) return '12 PM';
    return `${i - 12} PM`;
  });

  const dayOfWeekName = selectedDate.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const dayNumber = selectedDate.getDate();

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-900 overflow-hidden select-none">
      {/* Top Header: Day Name + Date Badge */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-10">
        {/* Timezone label in top-left gutter (matches screenshot e.g. "GMT+05:30") */}
        <div className="w-16 sm:w-20 shrink-0 text-right pr-2 sm:pr-3 py-3">
          <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 font-mono">
            {timezone}
          </span>
        </div>

        {/* Selected Day Header Column (matches screenshot: "FRI", circular blue "23") */}
        <div className="flex-1 pl-4 py-2 flex flex-col items-start">
          <span
            className={`text-xs font-bold tracking-wider ${
              isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {dayOfWeekName}
          </span>
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg mt-0.5 transition ${
              isToday
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {dayNumber}
          </div>
        </div>
      </div>

      {/* Scrollable Time Grid */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto relative scroll-smooth"
      >
        <div className="flex relative" style={{ height: `${24 * HOUR_HEIGHT}px` }}>
          {/* Left Time Labels Column */}
          <div className="w-16 sm:w-20 shrink-0 text-right pr-2 sm:pr-3 select-none">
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

          {/* Main Grid Lines & Click-to-create target */}
          <div className="flex-1 relative border-l border-slate-200 dark:border-slate-800">
            {/* Horizontal hour lines */}
            {hours.map((_, idx) => {
              const isPast = new Date(
                selectedDate.getFullYear(),
                selectedDate.getMonth(),
                selectedDate.getDate(),
                idx,
                59,
                59,
                999
              ).getTime() < Date.now();

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (isPast) return;
                    onCreateAtTime(selectedDate, idx);
                  }}
                  className={`border-b border-slate-100 dark:border-slate-800/80 transition ${
                    isPast
                      ? 'bg-slate-50/40 dark:bg-slate-900/40 cursor-not-allowed select-none'
                      : 'hover:bg-blue-50/20 dark:hover:bg-blue-950/20 cursor-pointer'
                  }`}
                  style={{ height: `${HOUR_HEIGHT}px` }}
                  title={isPast ? 'Past time slots cannot be booked' : `Click to schedule at ${hours[idx]}`}
                />
              );
            })}

            {/* Red Current-Time Line (Matches reference screenshot with indicator dot on left) */}
            {isToday && (
              <div
                className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                style={{ top: `${(currentMinutes / 60) * HOUR_HEIGHT}px` }}
              >
                {/* Red circle dot on left */}
                <div className="w-3 h-3 rounded-full bg-red-600 -ml-1.5 shadow-xs ring-2 ring-white dark:ring-slate-900 shrink-0" />
                {/* Red horizontal line across grid */}
                <div className="h-[2px] bg-red-600 w-full" />
              </div>
            )}

            {/* Rendered Events (Side-by-side with overlapping support) */}
            {positionedEvents.map((ev) => {
              const isBusy = ev.isBusyOnly || ev.eventType === 'busy';
              const isShared = ev.isShared;
              const isCancelled = ev.status === 'cancelled';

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
                  className={`absolute rounded-xl px-2.5 py-1.5 overflow-hidden transition shadow-2xs hover:shadow-md cursor-pointer border select-none ${
                    isBusy
                      ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      : isCancelled
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 line-through'
                      : isShared
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                      : 'bg-[#e8f0fe] dark:bg-sky-950/50 border border-[#039be5] text-[#039be5] dark:text-sky-300'
                  }`}
                  title={`${ev.title} (${formatTimeRange(ev.startTime, ev.endTime, ev.durationMinutes)})`}
                >
                  <div className="flex items-start justify-between gap-1 leading-tight">
                    <span className="font-semibold text-xs truncate">
                      {ev.title}
                      {ev.height <= 36 ? `, ${formatTimeRange(ev.startTime, ev.endTime, ev.durationMinutes).split('–')[0].trim()}` : ''}
                    </span>
                    {isBusy && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                  </div>

                  {ev.height > 36 && (
                    <div className="text-[11px] font-medium opacity-90 mt-0.5 truncate text-[#0288d1] dark:text-sky-200">
                      <span>{formatTimeRange(ev.startTime, ev.endTime, ev.durationMinutes)}</span>
                      {ev.hostName && !isBusy && (
                        <span className="text-slate-500 dark:text-slate-400 ml-1.5">• {ev.hostName}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
