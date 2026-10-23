import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Users,
  Calendar,
  Clock,
  Sparkles,
  Search,
  X,
  UserCheck,
  Check,
} from 'lucide-react';
import { getMonthGrid } from '../../utils/calendarLayout.js';
import { searchService } from '../../services/searchService.js';
import UserAvatar from '../UserAvatar.jsx';

export const CalendarSidebar = ({
  currentDate,
  selectedDate,
  onSelectDate,
  onOpenCreate,
  activePerson,
  onSelectPerson,
  onClearPerson,
  allMeetings = [],
  firstDayOfWeek = 0,
}) => {
  const [miniYear, setMiniYear] = useState(selectedDate.getFullYear());
  const [miniMonth, setMiniMonth] = useState(selectedDate.getMonth());
  const [createDropdownOpen, setCreateDropdownOpen] = useState(false);
  const [bookingCollapsed, setBookingCollapsed] = useState(false);
  const [insightsCollapsed, setInsightsCollapsed] = useState(false);

  // People search state
  const [peopleSearchQuery, setPeopleSearchQuery] = useState('');
  const [peopleResults, setPeopleResults] = useState([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleDropdownOpen, setPeopleDropdownOpen] = useState(false);
  const peopleRef = useRef(null);
  const createRef = useRef(null);

  // Sync mini calendar month with selectedDate
  useEffect(() => {
    setMiniYear(selectedDate.getFullYear());
    setMiniMonth(selectedDate.getMonth());
  }, [selectedDate]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (peopleRef.current && !peopleRef.current.contains(e.target)) {
        setPeopleDropdownOpen(false);
      }
      if (createRef.current && !createRef.current.contains(e.target)) {
        setCreateDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Search users debounce
  useEffect(() => {
    if (!peopleSearchQuery.trim()) {
      setPeopleResults([]);
      setPeopleDropdownOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setPeopleLoading(true);
      try {
        const users = await searchService.searchUsers(peopleSearchQuery);
        setPeopleResults(users || []);
        setPeopleDropdownOpen(true);
      } catch (err) {
        console.warn('People search notice:', err);
      } finally {
        setPeopleLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [peopleSearchQuery]);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const prevMiniMonth = () => {
    if (miniMonth === 0) {
      setMiniMonth(11);
      setMiniYear(miniYear - 1);
    } else {
      setMiniMonth(miniMonth - 1);
    }
  };

  const nextMiniMonth = () => {
    if (miniMonth === 11) {
      setMiniMonth(0);
      setMiniYear(miniYear + 1);
    } else {
      setMiniMonth(miniMonth + 1);
    }
  };

  const miniGrid = getMonthGrid(miniYear, miniMonth, firstDayOfWeek);
  const now = new Date();

  // Calculate Time Insights from actual meetings
  const targetYear = selectedDate.getFullYear();
  const targetMonth = selectedDate.getMonth();
  const targetDay = selectedDate.getDate();

  const selectedDayMeetings = allMeetings.filter((m) => {
    if (m.status === 'cancelled') return false;
    const d = new Date(m.startTime || m.startDateTime || m.scheduledDate);
    return d.getFullYear() === targetYear && d.getMonth() === targetMonth && d.getDate() === targetDay;
  });

  const totalDayMinutes = selectedDayMeetings.reduce((acc, m) => acc + (Number(m.durationMinutes) || 45), 0);
  const totalDayHours = (totalDayMinutes / 60).toFixed(1).replace('.0', '');

  // Average meeting duration
  const validDurations = allMeetings
    .filter((m) => m.status !== 'cancelled' && m.durationMinutes)
    .map((m) => Number(m.durationMinutes));
  const avgMinutes = validDurations.length > 0
    ? Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length)
    : 45;
  const avgHours = (avgMinutes / 60).toFixed(1).replace('.0', '');

  const upcomingCount = allMeetings.filter(
    (m) => new Date(m.startTime || m.scheduledDate) >= now && m.status !== 'cancelled'
  ).length;

  const dayHeaderLabel = selectedDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).toUpperCase();

  const dayHeaders = firstDayOfWeek === 1
    ? ['M', 'T', 'W', 'T', 'F', 'S', 'S']
    : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  return (
    <aside className="w-64 sm:w-68 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-5 overflow-y-auto select-none">
      {/* 1. Google Calendar-Style "+ Create" Pill Button */}
      <div className="relative" ref={createRef}>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onOpenCreate({ eventType: 'meeting' })}
            className="flex items-center gap-3 px-5 py-3 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:shadow-md hover:bg-slate-50 dark:hover:bg-slate-750 transition cursor-pointer shadow-xs text-slate-800 dark:text-white font-medium text-sm group"
          >
            <div className="w-6 h-6 flex items-center justify-center">
              <Plus className="w-5 h-5 text-blue-600 transition group-hover:scale-110" />
            </div>
            <span>Create</span>
            <ChevronDown
              onClick={(e) => {
                e.stopPropagation();
                setCreateDropdownOpen(!createDropdownOpen);
              }}
              className="w-4 h-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-1"
            />
          </button>
        </div>

        {createDropdownOpen && (
          <div className="absolute left-0 mt-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl py-1.5 z-50 animate-fadeIn text-xs">
            <button
              type="button"
              onClick={() => {
                onOpenCreate({ eventType: 'meeting' });
                setCreateDropdownOpen(false);
              }}
              className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 font-medium"
            >
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>Meeting Event</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenCreate({ eventType: 'booking', durationMinutes: 30 });
                setCreateDropdownOpen(false);
              }}
              className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 font-medium"
            >
              <Clock className="w-4 h-4 text-emerald-600" />
              <span>30 Min Session</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenCreate({ eventType: 'focus', durationMinutes: 60 });
                setCreateDropdownOpen(false);
              }}
              className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 font-medium"
            >
              <Sparkles className="w-4 h-4 text-violet-600" />
              <span>Focus Time</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Mini Monthly Calendar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {monthNames[miniMonth]} {miniYear}
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={prevMiniMonth}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
              title="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={nextMiniMonth}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
              title="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mini Calendar Day Headers */}
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
          {dayHeaders.map((dh, idx) => (
            <span key={idx} className="py-0.5">{dh}</span>
          ))}
        </div>

        {/* Mini Calendar Date Cells */}
        <div className="grid grid-cols-7 text-center text-xs">
          {miniGrid.map((item, idx) => {
            const d = item.date;
            const dayNum = d.getDate();

            const isToday =
              now.getFullYear() === d.getFullYear() &&
              now.getMonth() === d.getMonth() &&
              now.getDate() === dayNum;

            const isSelected =
              selectedDate.getFullYear() === d.getFullYear() &&
              selectedDate.getMonth() === d.getMonth() &&
              selectedDate.getDate() === dayNum;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectDate(d)}
                className={`h-7 w-7 mx-auto rounded-full flex items-center justify-center text-[11px] font-medium transition cursor-pointer ${
                  isToday
                    ? 'bg-blue-600 text-white font-bold shadow-xs'
                    : isSelected
                    ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 font-bold'
                    : item.isCurrentMonth
                    ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. "Meet with..." / People Search */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800" ref={peopleRef}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Meet with...
          </span>
          {activePerson && (
            <button
              type="button"
              onClick={onClearPerson}
              className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-0.5"
            >
              <span>Back to mine</span>
            </button>
          )}
        </div>

        {/* Active Selected Person Chip */}
        {activePerson ? (
          <div className="flex items-center justify-between p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900/60">
            <div className="flex items-center gap-2 min-w-0">
              <UserAvatar user={activePerson} size="xs" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-blue-900 dark:text-blue-100 truncate">
                  {activePerson.name}
                </p>
                <p className="text-[10px] text-blue-600 dark:text-blue-400 truncate">
                  {activePerson.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearPerson}
              className="p-1 text-blue-400 hover:text-blue-600 dark:hover:text-blue-200 transition"
              title="Close shared calendar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                placeholder="Search for people"
                value={peopleSearchQuery}
                onChange={(e) => setPeopleSearchQuery(e.target.value)}
                onFocus={() => {
                  if (peopleResults.length > 0) setPeopleDropdownOpen(true);
                }}
                className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              {peopleSearchQuery && (
                <button
                  type="button"
                  onClick={() => setPeopleSearchQuery('')}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* People search results dropdown */}
            {peopleDropdownOpen && (
              <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 py-1 divide-y divide-slate-100 dark:divide-slate-800">
                {peopleLoading ? (
                  <p className="p-3 text-[11px] text-slate-400 text-center">Searching registered users...</p>
                ) : peopleResults.length === 0 ? (
                  <p className="p-3 text-[11px] text-slate-400 text-center">No registered users found</p>
                ) : (
                  peopleResults.map((p) => (
                    <button
                      key={p.firebaseUid || p._id || p.email}
                      type="button"
                      onClick={() => {
                        onSelectPerson(p);
                        setPeopleSearchQuery('');
                        setPeopleDropdownOpen(false);
                      }}
                      className="w-full text-left p-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <UserAvatar user={p} size="xs" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">{p.email}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Booking Pages Section */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div
          onClick={() => setBookingCollapsed(!bookingCollapsed)}
          className="flex items-center justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Booking pages
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCreate({ eventType: 'booking' });
              }}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600"
              title="Add booking session"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {bookingCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            )}
          </div>
        </div>

        {!bookingCollapsed && (
          <div className="space-y-1.5 pt-1 text-xs">
            <button
              type="button"
              onClick={() => onOpenCreate({ title: 'Regarding Morning Exercise...', durationMinutes: 30 })}
              className="w-full text-left flex items-center gap-2 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="truncate">Regarding Morning Exercis...</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCreate({ title: '15 Min Quick Catchup', durationMinutes: 15 })}
              className="w-full text-left flex items-center gap-2 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">15 Min Quick Catchup</span>
            </button>
          </div>
        )}
      </div>

      {/* 5. Time Insights Section */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div
          onClick={() => setInsightsCollapsed(!insightsCollapsed)}
          className="flex items-center justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Time Insights
          </span>
          {insightsCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          )}
        </div>

        {!insightsCollapsed && (
          <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 pt-0.5">
            <span className="text-[10px] font-bold tracking-wider text-slate-400 block uppercase">
              {dayHeaderLabel}
            </span>
            <p className="font-medium text-slate-700 dark:text-slate-300">
              {totalDayHours} hr in meetings <span className="text-slate-400 text-[11px]">(avg: {avgHours} hr)</span>
            </p>
            <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800">
              <span>Upcoming meetings</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">{upcomingCount}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
