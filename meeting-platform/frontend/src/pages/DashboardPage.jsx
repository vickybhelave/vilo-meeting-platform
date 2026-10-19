import React, { useState } from 'react';
import { useOutletContext, Link, useNavigate } from 'react-router-dom';
import {
  Video,
  Plus,
  LogIn,
  Calendar,
  Clock,
  Sparkles,
  ArrowRight,
  Shield,
  Users,
  CheckCircle2,
  CalendarCheck2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useMeetings } from '../hooks/useMeetings.js';
import UserAvatar from '../components/UserAvatar.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import MeetingCard from '../components/MeetingCard.jsx';
import MeetingDetailsModal from '../components/MeetingDetailsModal.jsx';
import EditMeetingModal from '../components/EditMeetingModal.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { formatDateTime } from '../utils/dateFormatter.js';

export const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { onOpenCreate, onOpenJoin, onOpenSchedule } = useOutletContext();
  const {
    meetings,
    loading,
    refreshMeetings,
    updateMeeting,
    cancelMeeting,
  } = useMeetings();

  const [detailsMeeting, setDetailsMeeting] = useState(null);
  const [editingMeeting, setEditingMeeting] = useState(null);

  const todayList = meetings?.today || [];
  const upcomingList = meetings?.upcoming || [];
  const recentList = meetings?.recent || [];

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

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-12">
      {/* Welcome Hero Profile Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl border border-indigo-800/40">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <UserAvatar user={user} size="xl" showStatus={true} />
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Welcome back, {user?.name}!
                </h1>
                <StatusBadge status={user?.status} />
              </div>
              <p className="text-sm text-indigo-200/80 mt-1 flex items-center gap-2">
                <span>{user?.email}</span>
                <span>•</span>
                <span className="font-mono text-xs uppercase bg-indigo-800/60 px-2 py-0.5 rounded">
                  {user?.role || 'user'}
                </span>
              </p>
              <p className="text-xs text-indigo-300/60 mt-2">
                Last login: {formatDateTime(user?.lastLogin)}
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={onOpenCreate}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-slate-100 text-indigo-950 font-bold text-sm shadow-lg shadow-black/20 hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
            >
              <Plus className="w-4 h-4 text-indigo-600" />
              <span>New Meeting</span>
            </button>
            <button
              onClick={onOpenJoin}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-800/60 hover:bg-indigo-800 text-white font-semibold text-sm border border-indigo-700/60 hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Join Meeting</span>
            </button>
            <button
              onClick={() => navigate('/meetings/schedule')}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-800/60 hover:bg-indigo-800 text-white font-semibold text-sm border border-indigo-700/60 hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>Schedule</span>
            </button>
          </div>
        </div>
      </div>

      {/* Counters & Analytics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Today's Meetings
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <CalendarCheck2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
            {todayList.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Upcoming Schedule
            </span>
            <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/80 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
            {upcomingList.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Recent Sessions
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
            {recentList.length}
          </p>
        </div>
      </div>

      {/* 1. TODAY'S MEETINGS SECTION */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-ping" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Today's Meetings</span>
              <span className="text-xs bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 font-semibold px-2 py-0.5 rounded-full">
                {todayList.length} scheduled
              </span>
            </h2>
          </div>
        </div>

        {loading ? (
          <div className="py-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <LoadingSpinner size="sm" text="Checking today's schedule..." />
          </div>
        ) : todayList.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center text-slate-500 dark:text-slate-400">
            <CalendarCheck2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-medium">No meetings scheduled for today</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Start an instant meeting or schedule a session for later.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {todayList.map((m) => (
              <MeetingCard
                key={m._id || m.meetingId || m.meetingCode}
                meeting={m}
                currentUser={user}
                isToday={true}
                onJoin={handleJoin}
                onDetails={setDetailsMeeting}
                onEdit={handleEdit}
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </section>

      {/* 2. UPCOMING MEETINGS SECTION */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-violet-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Upcoming Meetings
            </h2>
          </div>
          <Link
            to="/meetings/upcoming"
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="py-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <LoadingSpinner size="sm" text="Loading upcoming schedule..." />
          </div>
        ) : upcomingList.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center text-slate-500 dark:text-slate-400">
            <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-medium">No upcoming meetings</p>
            <button
              onClick={() => navigate('/meetings/schedule')}
              className="mt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Schedule a Meeting
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {upcomingList.slice(0, 3).map((m) => (
              <MeetingCard
                key={m._id || m.meetingId || m.meetingCode}
                meeting={m}
                currentUser={user}
                onJoin={handleJoin}
                onDetails={setDetailsMeeting}
                onEdit={handleEdit}
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </section>

      {/* 3. RECENT MEETINGS SECTION */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Recent Meetings
            </h2>
          </div>
          <Link
            to="/meetings/recent"
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="py-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <LoadingSpinner size="sm" text="Loading history..." />
          </div>
        ) : recentList.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center text-slate-500 dark:text-slate-400">
            <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-medium">No recent meetings found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentList.slice(0, 3).map((m) => (
              <MeetingCard
                key={m._id || m.meetingId || m.meetingCode}
                meeting={m}
                currentUser={user}
                isRecent={true}
                onJoin={handleJoin}
                onDetails={setDetailsMeeting}
                onEdit={handleEdit}
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </section>

      {/* Modals for Details and Editing */}
      <MeetingDetailsModal
        isOpen={Boolean(detailsMeeting)}
        meeting={detailsMeeting}
        currentUser={user}
        onClose={() => setDetailsMeeting(null)}
        onJoin={handleJoin}
        onEdit={handleEdit}
        onCancel={handleCancel}
      />

      <EditMeetingModal
        isOpen={Boolean(editingMeeting)}
        meeting={editingMeeting}
        onClose={() => setEditingMeeting(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
};

export default DashboardPage;
