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
  Video,
  Target,
  CheckSquare,
  CalendarDays,
  Moon,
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
  typeFilters = {
    meeting: true,
    goal: true,
    task: true,
    event: true,
    focus: true,
  },
  onToggleTypeFilter,
}) => {
  const [miniYear, setMiniYear] = useState(selectedDate.getFullYear());
  const [miniMonth, setMiniMonth] = useState(selectedDate.getMonth());
  const [createDropdownOpen, setCreateDropdownOpen] = useState(false);
  const [bookingCollapsed, setBookingCollapsed] = useState(false);
  const [calendarsCollapsed, setCalendarsCollapsed] = useState(false);
  const [insightsCollapsed, setInsightsCollapsed] = useState(false);

  // People search state
  const [peopleSearchQuery, setPeopleSearchQuery] = useState('');
  const [peopleResults, setPeopleResults] = useState([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState('');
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
      setPeopleError('');
      setPeopleDropdownOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setPeopleLoading(true);
      setPeopleError('');
      try {
        const users = await searchService.searchUsers(peopleSearchQuery);
        setPeopleResults(users || []);
        setPeopleDropdownOpen(true);
      } catch (err) {
        console.warn('People search error:', err);
        setPeopleError('Failed to search users. Please retry.');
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

  // Helper: A real calendar event or actual meeting (exclude solo abandoned test rooms)
  const isValidCalendarMeeting = (m) => {
    if (!m || m.status === 'cancelled') return false;
    // Scheduled calendar event/goal/task/event/focus
    if (m.eventType && m.eventType !== 'meeting') return true;
    // Scheduled meeting with custom title or invitees
    if (m.scheduledDate && m.title !== 'Instant Meeting') return true;
    // For instant meetings, only count if multiple participants actually joined
    const pCount = Array.isArray(m.participants) ? m.participants.length : 0;
    return pCount >= 2;
  };

  const selectedDayMeetings = allMeetings.filter((m) => {
    if (!isValidCalendarMeeting(m)) return false;
    const d = new Date(m.startTime || m.startDateTime || m.scheduledDate);
    return d.getFullYear() === targetYear && d.getMonth() === targetMonth && d.getDate() === targetDay;
  });

  const totalDayMinutes = selectedDayMeetings.reduce((acc, m) => {
    const dur = Number(m.durationMinutes) || Number(m.duration) || 0;
    return acc + Math.min(dur, 240);
  }, 0);

  const formatMeetingDuration = (totalMinutes) => {
    if (!totalMinutes || totalMinutes <= 0) return '0 hr';
    if (totalMinutes < 60) return `${totalMinutes} min`;
    const hrs = (totalMinutes / 60).toFixed(1).replace('.0', '');
    return `${hrs} hr`;
  };

  const totalDayHoursText = formatMeetingDuration(totalDayMinutes);

  // Average meeting duration among real meetings
  const validMeetings = allMeetings.filter(isValidCalendarMeeting);
  const validDurations = validMeetings
    .map((m) => Math.min(Number(m.durationMinutes) || Number(m.duration) || 0, 240))
    .filter((d) => d > 0);

  const avgMinutes = validDurations.length > 0
    ? Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length)
    : 0;
  const avgHoursText = formatMeetingDuration(avgMinutes);

  const upcomingCount = allMeetings.filter(
    (m) => isValidCalendarMeeting(m) && new Date(m.startTime || m.scheduledDate) >= now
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

  const CALENDAR_TYPES = [
    { id: 'meeting', label: 'Meetings', color: '#0284c7', icon: Video },
    { id: 'goal', label: 'Goals', color: '#10b981', icon: Target },
    { id: 'task', label: 'Tasks', color: '#6366f1', icon: CheckSquare },
    { id: 'event', label: 'Events', color: '#f59e0b', icon: CalendarDays },
    { id: 'focus', label: 'Focus Time', color: '#8b5cf6', icon: Moon },
  ];

  return (
    <aside className="w-full shrink-0 bg-white dark:bg-slate-900 p-3 sm:p-4 space-y-5 select-none pb-24 lg:pb-6">
      {/* 1. Google Calendar-Style "+ Create" Pill Button with 5 Options */}
      <div className="relative" ref={createRef}>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setCreateDropdownOpen(!createDropdownOpen)}
            className="flex items-center gap-3 px-5 py-3 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:shadow-md hover:bg-slate-50 dark:hover:bg-slate-750 transition cursor-pointer shadow-xs text-slate-800 dark:text-white font-medium text-sm group"
          >
            <div className="w-6 h-6 flex items-center justify-center">
              <Plus className="w-5 h-5 text-blue-600 transition group-hover:scale-110" />
            </div>
            <span>Create</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-1 transition-transform ${createDropdownOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {createDropdownOpen && (
          <div className="absolute left-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl py-2 z-50 animate-fadeIn text-xs divide-y divide-slate-100 dark:divide-slate-800">
            <div className="py-1">
              <button
                type="button"
                onClick={() => {
                  onOpenCreate({ eventType: 'meeting' });
                  setCreateDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center gap-3 text-slate-800 dark:text-slate-100 font-semibold group transition"
              >
                <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Video className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">1. Meeting</p>
                  <p className="text-[10px] text-slate-400 font-normal">Video or room meeting</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCreate({ eventType: 'goal' });
                  setCreateDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-3 text-slate-800 dark:text-slate-100 font-semibold group transition"
              >
                <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Target className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">2. Goal</p>
                  <p className="text-[10px] text-slate-400 font-normal">Exercise, study, habit</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCreate({ eventType: 'task' });
                  setCreateDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-3 text-slate-800 dark:text-slate-100 font-semibold group transition"
              >
                <div className="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <CheckSquare className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">3. Task</p>
                  <p className="text-[10px] text-slate-400 font-normal">To-do item with priority</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCreate({ eventType: 'event' });
                  setCreateDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-3 text-slate-800 dark:text-slate-100 font-semibold group transition"
              >
                <div className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <CalendarDays className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">4. Event</p>
                  <p className="text-[10px] text-slate-400 font-normal">Standard calendar event</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCreate({ eventType: 'focus' });
                  setCreateDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-purple-50 dark:hover:bg-purple-950/40 flex items-center gap-3 text-slate-800 dark:text-slate-100 font-semibold group transition"
              >
                <div className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <Moon className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">5. Focus Time / Busy</p>
                  <p className="text-[10px] text-slate-400 font-normal">Block study, coding, rest</p>
                </div>
              </button>
            </div>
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
                ) : peopleError ? (
                  <p className="p-3 text-[11px] text-rose-500 text-center">{peopleError}</p>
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

      {/* 4.5. My Calendars / Type Filters */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div
          onClick={() => setCalendarsCollapsed(!calendarsCollapsed)}
          className="flex items-center justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            My calendars
          </span>
          {calendarsCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          )}
        </div>

        {!calendarsCollapsed && (
          <div className="space-y-1.5 pt-0.5 text-xs">
            {CALENDAR_TYPES.map((t) => {
              const IconComp = t.icon;
              const isChecked = typeFilters[t.id] !== false;
              return (
                <label
                  key={t.id}
                  className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 cursor-pointer transition select-none group"
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleTypeFilter && onToggleTypeFilter(t.id)}
                    className="sr-only"
                  />
                  <div
                    className="w-4 h-4 rounded flex items-center justify-center transition border"
                    style={{
                      backgroundColor: isChecked ? t.color : 'transparent',
                      borderColor: t.color,
                    }}
                  >
                    {isChecked && <Check className="w-3 h-3 text-white stroke-[3]" />}
                  </div>
                  <IconComp className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 shrink-0" />
                  <span
                    className={`font-medium truncate ${
                      isChecked
                        ? 'text-slate-800 dark:text-slate-200'
                        : 'text-slate-400 dark:text-slate-500 line-through'
                    }`}
                  >
                    {t.label}
                  </span>
                </label>
              );
            })}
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
              {totalDayMinutes === 0 ? (
                <span>0 hr in meetings</span>
              ) : (
                <>
                  {totalDayHoursText} in meetings{' '}
                  <span className="text-slate-400 text-[11px]">(avg: {avgHoursText})</span>
                </>
              )}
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

