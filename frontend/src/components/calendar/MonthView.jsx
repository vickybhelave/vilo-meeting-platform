import React from 'react';
import { getMonthGrid, formatGoogleTime } from '../../utils/calendarLayout.js';
import {
  Lock,
  Repeat,
  Video,
  Target,
  CheckSquare,
  Calendar as CalendarIcon,
  Moon,
} from 'lucide-react';

export const MonthView = ({
  selectedDate,
  events = [],
  onSelectEvent,
  onSelectDate,
  onViewChange,
  firstDayOfWeek = 0,
}) => {
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  const grid = getMonthGrid(year, month, firstDayOfWeek);
  const now = new Date();

  const dayHeaders = firstDayOfWeek === 1
    ? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
    : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  const getTypeChip = (ev) => {
    const type = ev.eventType || 'meeting';
    const isCompleted = type === 'task' && ev.taskStatus === 'completed';

    if (ev.isBusyOnly || type === 'busy') {
      return {
        icon: <Lock className="w-2.5 h-2.5 shrink-0" />,
        className: 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
      };
    }
    if (ev.isShared) {
      return {
        icon: <Video className="w-2.5 h-2.5 shrink-0" />,
        className: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border-l-2 border-amber-500',
      };
    }

    switch (type) {
      case 'goal':
        return {
          icon: <Target className="w-2.5 h-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />,
          className: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border-l-2 border-emerald-500',
        };
      case 'task':
        return {
          icon: <CheckSquare className="w-2.5 h-2.5 shrink-0 text-indigo-600 dark:text-indigo-400" />,
          className: isCompleted
            ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 line-through'
            : 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-900 dark:text-indigo-200 border-l-2 border-indigo-500',
        };
      case 'event':
        return {
          icon: <CalendarIcon className="w-2.5 h-2.5 shrink-0 text-amber-600 dark:text-amber-400" />,
          className: 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border-l-2 border-amber-500',
        };
      case 'focus':
        return {
          icon: <Moon className="w-2.5 h-2.5 shrink-0 text-purple-600 dark:text-purple-400" />,
          className: 'bg-purple-100 dark:bg-purple-950/80 text-purple-900 dark:text-purple-200 border-l-2 border-purple-500',
        };
      default:
        return {
          icon: <Video className="w-2.5 h-2.5 shrink-0 text-blue-600 dark:text-blue-400" />,
          className: 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-200 border-l-2 border-blue-600',
        };
    }
  };


  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-900 overflow-x-auto overflow-y-hidden select-none">
      <div className="min-w-[560px] sm:min-w-full flex-1 flex flex-col h-full overflow-hidden">
        {/* Day of Week Headers */}
      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
        {dayHeaders.map((dh, idx) => (
          <span key={idx}>{dh}</span>
        ))}
      </div>

      {/* Month Days Grid */}
      <div className="flex-1 grid grid-cols-7 grid-rows-5 sm:grid-rows-6 divide-x divide-y divide-slate-100 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 overflow-y-auto">
        {grid.map((cell, idx) => {
          const d = cell.date;
          const dayNum = d.getDate();
          const cellYear = d.getFullYear();
          const cellMonth = d.getMonth();

          const isToday =
            now.getFullYear() === cellYear &&
            now.getMonth() === cellMonth &&
            now.getDate() === dayNum;

          const isSelected =
            selectedDate.getFullYear() === cellYear &&
            selectedDate.getMonth() === cellMonth &&
            selectedDate.getDate() === dayNum;

          // Filter meetings for this cell's date
          const cellEvents = events.filter((ev) => {
            if (ev.status === 'cancelled') return false;
            const s = new Date(ev.startTime || ev.startDateTime || ev.scheduledDate);
            return (
              s.getFullYear() === cellYear &&
              s.getMonth() === cellMonth &&
              s.getDate() === dayNum
            );
          });

          const visibleEvents = cellEvents.slice(0, 3);
          const hiddenCount = cellEvents.length - visibleEvents.length;

          return (
            <div
              key={idx}
              onClick={() => onSelectDate(d)}
              className={`p-1.5 flex flex-col min-h-[90px] transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850/60 ${
                !cell.isCurrentMonth ? 'bg-slate-50/50 dark:bg-slate-900/40 text-slate-400' : ''
              }`}
            >
              {/* Day Number Header */}
              <div className="flex items-center justify-center mb-1">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold ${
                    isToday
                      ? 'bg-blue-600 text-white font-bold shadow-xs'
                      : isSelected
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold'
                      : cell.isCurrentMonth
                      ? 'text-slate-700 dark:text-slate-300'
                      : 'text-slate-300 dark:text-slate-600'
                  }`}
                >
                  {dayNum}
                </span>
              </div>

              {/* Event Chips */}
              <div className="space-y-1 flex-1 overflow-hidden">
                {visibleEvents.map((ev) => {
                  const { icon, className } = getTypeChip(ev);
                  const isBusy = ev.isBusyOnly || ev.eventType === 'busy';

                  return (
                    <div
                      key={ev._id || ev.meetingId || ev.meetingCode}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(ev);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-medium truncate flex items-center gap-1 transition shadow-2xs hover:shadow-xs cursor-pointer ${className}`}
                      title={`${ev.title} (${formatGoogleTime(ev.startTime)})`}
                    >
                      {icon}
                      <span className="font-mono text-[9px] font-bold opacity-80 shrink-0">
                        {formatGoogleTime(ev.startTime)}
                      </span>
                      {(ev.isRecurring || ev.seriesId) && (
                        <Repeat className="w-2.5 h-2.5 shrink-0 opacity-80" />
                      )}
                      <span className="truncate">{ev.title}</span>
                      {isBusy && <Lock className="w-2.5 h-2.5 shrink-0 ml-auto" />}
                    </div>
                  );
                })}

                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDate(d);
                      onViewChange('day');
                    }}
                    className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline pl-1 cursor-pointer block"
                  >
                    +{hiddenCount} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
};
