import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Video,
  Users,
  CheckCircle2,
  CalendarCheck2,
  ArrowRight,
  CalendarDays,
  Plus,
} from 'lucide-react';
import { useMeetings } from '../hooks/useMeetings.js';
import { useAuth } from '../hooks/useAuth.js';
import MeetingDetailsModal from '../components/MeetingDetailsModal.jsx';
import EditMeetingModal from '../components/EditMeetingModal.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { formatTime, formatDate } from '../utils/dateFormatter.js';

export const CalendarPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    meetings,
    loading,
    refreshMeetings,
    updateMeeting,
    cancelMeeting,
  } = useMeetings();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'agenda'
  const [detailsMeeting, setDetailsMeeting] = useState(null);
  const [editingMeeting, setEditingMeeting] = useState(null);

  const allMeetings = meetings?.all || [];

  // Group meetings into categories
  const now = new Date();
  const upcomingMeetings = useMemo(
    () => allMeetings.filter((m) => new Date(m.scheduledDate) >= now && m.status !== 'cancelled'),
    [allMeetings]
  );
  const scheduledMeetings = useMemo(
    () => allMeetings.filter((m) => m.status === 'upcoming' || m.status === 'scheduled'),
    [allMeetings]
  );
  const pastMeetings = useMemo(
    () => allMeetings.filter((m) => new Date(m.scheduledDate) < now || m.status === 'completed'),
    [allMeetings]
  );

  // Month navigation helpers
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const goToToday = () => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDate(today);
  };

  // Map meetings by date string (YYYY-MM-DD)
  const meetingsByDate = useMemo(() => {
    const map = new Map();
    allMeetings.forEach((m) => {
      const d = new Date(m.scheduledDate || m.startTime);
      if (!isNaN(d.getTime())) {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(m);
      }
    });
    return map;
  }, [allMeetings]);

  const selectedDateKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
  const meetingsOnSelectedDate = meetingsByDate.get(selectedDateKey) || [];

  const handleJoin = (meetingIdOrCode) => {
    navigate(`/meet/${meetingIdOrCode}`);
  };

  const handleEdit = (meeting) => {
    setEditingMeeting(meeting);
  };

  const handleCancel = async (meetingId) => {
    try {
      await cancelMeeting(meetingId);
      await refreshMeetings();
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to cancel meeting');
    }
  };

  const handleSaveEdit = async (meetingId, payload) => {
    try {
      await updateMeeting(meetingId, payload);
      await refreshMeetings();
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to save changes');
    }
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <span>Meeting Calendar</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Interactive schedule showing upcoming, scheduled, and past meetings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/meetings/schedule')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Meeting</span>
          </button>
        </div>
      </div>

      {/* Summary Category Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Upcoming Meetings
            </span>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              {upcomingMeetings.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <CalendarDays className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Scheduled Sessions
            </span>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              {scheduledMeetings.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/80 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Past Meetings
            </span>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              {pastMeetings.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Calendar View & Selected Date Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar Grid (2 cols) */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          {/* Navigation Controls */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {monthNames[month]} {year}
              </h2>
              <button
                onClick={goToToday}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={prevMonth}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer text-slate-600 dark:text-slate-300"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={nextMonth}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer text-slate-600 dark:text-slate-300"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 text-center text-xs font-bold text-slate-400 py-2 border-b border-slate-100 dark:border-slate-800">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          {/* Month Days Grid */}
          {loading ? (
            <div className="py-20">
              <LoadingSpinner size="md" text="Loading calendar meetings..." />
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {/* Empty leading slots */}
              {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                <div key={`empty-${i}`} className="h-16 sm:h-20 rounded-2xl bg-slate-50/40 dark:bg-slate-800/20" />
              ))}

              {/* Month days */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const dateObj = new Date(year, month, dayNum);
                const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const dayMeetings = meetingsByDate.get(dayKey) || [];

                const isToday =
                  now.getFullYear() === year &&
                  now.getMonth() === month &&
                  now.getDate() === dayNum;

                const isSelected =
                  selectedDate.getFullYear() === year &&
                  selectedDate.getMonth() === month &&
                  selectedDate.getDate() === dayNum;

                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => setSelectedDate(dateObj)}
                    className={`h-16 sm:h-20 p-1 sm:p-2 rounded-2xl text-left flex flex-col justify-between transition cursor-pointer relative group ${
                      isSelected
                        ? 'ring-2 ring-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                        : isToday
                        ? 'bg-indigo-50/30 dark:bg-slate-800/80 border border-indigo-200 dark:border-indigo-800'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-slate-100 dark:border-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center ${
                          isToday
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {dayNum}
                      </span>
                      {dayMeetings.length > 0 && (
                        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-950 px-1 rounded-md">
                          {dayMeetings.length}
                        </span>
                      )}
                    </div>

                    {/* Chips for meetings */}
                    <div className="space-y-0.5 overflow-hidden">
                      {dayMeetings.slice(0, 2).map((m) => {
                        const isPast = new Date(m.scheduledDate) < now;
                        return (
                          <div
                            key={m._id || m.meetingId || m.meetingCode}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailsMeeting(m);
                            }}
                            className={`text-[9px] sm:text-[10px] font-medium px-1 sm:px-1.5 py-0.5 rounded truncate ${
                              m.status === 'cancelled'
                                ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-400 line-through'
                                : isPast
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                            }`}
                            title={`${m.title} (${formatTime(m.scheduledDate)})`}
                          >
                            {m.title}
                          </div>
                        );
                      })}
                      {dayMeetings.length > 2 && (
                        <span className="text-[9px] text-slate-400 font-bold block">
                          +{dayMeetings.length - 2} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Color Legend */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
              <span>Upcoming</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
              <span>Scheduled</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>Completed</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              <span>Cancelled</span>
            </div>
          </div>
        </div>

        {/* Selected Date Agenda Side Panel (1 col) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">
                Selected Date
              </span>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                {formatDate(selectedDate)}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {meetingsOnSelectedDate.length} meeting{meetingsOnSelectedDate.length === 1 ? '' : 's'} on this day
              </p>
            </div>

            {meetingsOnSelectedDate.length === 0 ? (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <CalendarIcon className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold">No meetings on this day</p>
                <button
                  onClick={() => navigate('/meetings/schedule')}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                >
                  Schedule one now
                </button>
              </div>
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {meetingsOnSelectedDate.map((m) => {
                  const isPast = new Date(m.scheduledDate) < now;
                  return (
                    <div
                      key={m._id || m.meetingId || m.meetingCode}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer space-y-2 group"
                      onClick={() => setDetailsMeeting(m)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {m.title}
                        </h4>
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            m.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                              : m.status === 'cancelled'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <Clock className="w-3 h-3" />
                        <span>{formatTime(m.scheduledDate)}</span>
                        <span>•</span>
                        <span>{m.durationMinutes || 45}m</span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-200/50 dark:border-slate-700/50 text-[11px]">
                        <span className="text-slate-400 truncate">
                          Host: <strong className="text-slate-700 dark:text-slate-300 font-medium">{m.hostName || 'Organizer'}</strong>
                        </span>
                        {m.status !== 'cancelled' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleJoin(m.meetingCode || m.meetingId);
                            }}
                            className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                          >
                            <span>Join</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={() => navigate('/meetings/schedule')}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4 text-indigo-600" />
              <span>Schedule New Session</span>
            </button>
          </div>
        </div>
      </div>

      {/* Meeting Details Modal */}
      <MeetingDetailsModal
        isOpen={Boolean(detailsMeeting)}
        meeting={detailsMeeting}
        currentUser={user}
        onClose={() => setDetailsMeeting(null)}
        onJoin={handleJoin}
        onEdit={handleEdit}
        onCancel={handleCancel}
      />

      {/* Edit Meeting Modal */}
      <EditMeetingModal
        isOpen={Boolean(editingMeeting)}
        meeting={editingMeeting}
        onClose={() => setEditingMeeting(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
};

export default CalendarPage;
