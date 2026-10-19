import React, { useState, useEffect, useMemo } from 'react';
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
  Copy,
  Check,
  ExternalLink,
  ChevronRight,
  Search,
  LayoutGrid,
  List,
  Edit3,
  Trash2,
  Mail,
  AlertCircle,
  Play,
  FileText,
  MonitorUp,
  ClipboardPaste,
  Radio,
  CalendarCheck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useMeetings } from '../hooks/useMeetings.js';
import UserAvatar from '../components/UserAvatar.jsx';
import MeetingDetailsModal from '../components/MeetingDetailsModal.jsx';
import EditMeetingModal from '../components/EditMeetingModal.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import DashboardSearch from '../components/DashboardSearch.jsx';
import MeetingCard from '../components/MeetingCard.jsx';
import { formatDate, formatTime } from '../utils/dateFormatter.js';
import { meetingService } from '../services/meetingService.js';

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
    invitations,
    respondToInvitation,
  } = useMeetings();

  // Navigation & Modals state
  const [detailsMeeting, setDetailsMeeting] = useState(null);
  const [editingMeeting, setEditingMeeting] = useState(null);

  // Layout & view preferences
  const [activeTab, setActiveTab] = useState('today'); // 'today' | 'upcoming' | 'recent'
  const [viewStyle, setViewStyle] = useState('timeline'); // 'timeline' | 'grid'
  const [filterQuery, setFilterQuery] = useState('');

  // Inline Quick-Join state
  const [inlineCode, setInlineCode] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [joiningInline, setJoiningInline] = useState(false);

  // Copy feedback state
  const [copiedCode, setCopiedCode] = useState(null);
  const [respondingInviteId, setRespondingInviteId] = useState(null);

  // Live clock
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-refresh meetings when tab gains focus or laptop wakes from sleep
  useEffect(() => {
    const handleFocus = () => {
      refreshMeetings();
    };

    window.addEventListener('focus', handleFocus);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshMeetings();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshMeetings]);

  const todayList = meetings?.today || [];
  const upcomingList = meetings?.upcoming || [];
  const recentList = meetings?.recent || [];
  const allList = meetings?.all || [];
  const pendingInvites = invitations?.pending || [];

  // Dynamic greeting
  const greeting = useMemo(() => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [currentTime]);

  // Spotlight Meeting: Finds ongoing meeting or next upcoming within today
  const spotlightMeeting = useMemo(() => {
    const now = currentTime.getTime();
    const ongoing = allList.find((m) => m.status === 'ongoing');
    if (ongoing) return ongoing;

    const nextUpcoming = [...allList]
      .filter(
        (m) =>
          m.status !== 'cancelled' &&
          m.status !== 'completed' &&
          new Date(m.scheduledDate || m.startTime).getTime() >= now - 15 * 60 * 1000
      )
      .sort(
        (a, b) =>
          new Date(a.scheduledDate || a.startTime) - new Date(b.scheduledDate || b.startTime)
      )[0];

    return nextUpcoming || null;
  }, [allList, currentTime]);

  // Recorded or summarized meetings
  const recordedMeetings = useMemo(() => {
    return allList
      .filter((m) => (m.recordings && m.recordings.length > 0) || (m.aiSummary && m.aiSummary.summary))
      .slice(0, 4);
  }, [allList]);

  const handleJoin = (meetingIdOrCode) => {
    if (!meetingIdOrCode) return;
    navigate(`/meet/${meetingIdOrCode}`);
  };

  const handleInlineJoinSubmit = async (e) => {
    if (e) e.preventDefault();
    const clean = inlineCode.trim().replace(/\s+/g, '').replace(/^https?:\/\/[^\/]+\/(?:meet|meeting)\//, '');
    if (!clean) {
      setInlineError('Please enter a valid 6-digit code');
      return;
    }

    setJoiningInline(true);
    setInlineError('');

    try {
      const data = await meetingService.getMeetingDetails(clean);
      if (data) {
        navigate(`/meet/${data.meetingId || data.meetingCode || clean}`);
      } else {
        navigate(`/meet/${clean}`);
      }
    } catch (err) {
      navigate(`/meet/${clean}`);
    } finally {
      setJoiningInline(false);
    }
  };

  const handlePasteCode = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.trim().replace(/\s+/g, '').replace(/^https?:\/\/[^\/]+\/(?:meet|meeting)\//, '');
      if (cleaned) {
        setInlineCode(cleaned);
        setInlineError('');
      }
    } catch (err) {
      console.warn('Clipboard read error:', err);
    }
  };

  const handleCopyCode = (code, e) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleEdit = (meeting) => {
    setEditingMeeting(meeting);
  };

  const handleCancel = async (meetingId) => {
    try {
      await cancelMeeting(meetingId);
      await refreshMeetings();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveEdit = async (meetingId, payload) => {
    try {
      await updateMeeting(meetingId, payload);
      await refreshMeetings();
    } catch (err) {
      console.error(err);
    }
  };

  const handleInviteResponse = async (invitationId, status) => {
    setRespondingInviteId(invitationId);
    try {
      await respondToInvitation(invitationId, status);
      await refreshMeetings();
    } catch (err) {
      console.error(err);
    } finally {
      setRespondingInviteId(null);
    }
  };

  // Filtered list based on active tab and search query
  const displayedMeetings = useMemo(() => {
    let base = activeTab === 'today' ? todayList : activeTab === 'upcoming' ? upcomingList : recentList;
    if (!filterQuery.trim()) return base;
    const q = filterQuery.toLowerCase().trim();
    return base.filter(
      (m) =>
        m.title?.toLowerCase().includes(q) ||
        m.meetingCode?.toLowerCase().includes(q) ||
        m.hostName?.toLowerCase().includes(q)
    );
  }, [activeTab, todayList, upcomingList, recentList, filterQuery]);

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16 font-sans">
      {/* 1. EXECUTIVE WELCOME & REAL-TIME STATUS BAR */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 uppercase">
              WebRTC Live Network Connected
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {greeting}, {user?.name?.split(' ')[0] || 'Member'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Host instant calls with 6-digit codes, share screens, chat, and access AI summaries.
          </p>
        </div>

        {/* Live Clock & Date Badge */}
        <div className="flex items-center gap-3 bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-4 py-2 rounded-xl shadow-xs self-start md:self-auto">
          <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div className="text-right">
            <div className="font-mono text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 tracking-wider">
              {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
            </div>
            <div className="text-[10px] text-slate-400 font-medium">
              {currentTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
        </div>
      </div>

      {/* 2. COMMAND LAUNCHER: 4 DISTINCT PRODUCTION-GRADE ACTION CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Action Launcher">
        {/* Card 1: Start Instant Meeting */}
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 text-white rounded-2xl p-5 shadow-lg shadow-indigo-600/15 flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl group-hover:scale-125 transition-transform duration-500" />
          <div className="space-y-3 relative z-10">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center text-white shadow-inner">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base tracking-tight text-white">
                New Instant Meeting
              </h2>
              <p className="text-xs text-indigo-100 mt-1 leading-relaxed">
                Launch a room in 1-click with a 6-digit numeric code ready to share.
              </p>
            </div>
          </div>

          <div className="pt-5 relative z-10">
            <button
              type="button"
              onClick={onOpenCreate}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-xs transition shadow-sm active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Start Call Now</span>
            </button>
          </div>
        </div>

        {/* Card 2: 6-Digit Direct Code Joiner */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400/80 dark:hover:border-indigo-500/80 rounded-2xl p-5 shadow-sm transition flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                <LogIn className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={handlePasteCode}
                className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 cursor-pointer transition"
                title="Paste from clipboard"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>Paste</span>
              </button>
            </div>
            <div>
              <h2 className="font-bold text-base text-slate-900 dark:text-white">
                Join with 6-Digit Code
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Enter numeric room code or paste meeting ID.
              </p>
            </div>
          </div>

          {/* Direct Input Form */}
          <form onSubmit={handleInlineJoinSubmit} className="pt-3 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={inlineCode}
                onChange={(e) => {
                  setInlineCode(e.target.value);
                  if (inlineError) setInlineError('');
                }}
                maxLength={20}
                placeholder="e.g. 583921"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white text-xs font-mono font-bold tracking-wider placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={joiningInline || !inlineCode.trim()}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-bold transition shadow-xs disabled:opacity-40 cursor-pointer shrink-0"
              >
                {joiningInline ? '...' : 'Join'}
              </button>
            </div>
            {inlineError && (
              <p className="text-[10px] text-rose-500 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{inlineError}</span>
              </p>
            )}
          </form>
        </div>

        {/* Card 3: Schedule Calendar Session */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-5 shadow-sm transition flex flex-col justify-between">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="font-bold text-base text-slate-900 dark:text-white">
                Schedule Meeting
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Set date, duration, passcodes, and send attendee invitations.
              </p>
            </div>
          </div>

          <div className="pt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/meetings/schedule')}
              className="flex-1 flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold transition cursor-pointer"
            >
              <span>Schedule</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/calendar')}
              className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-xs font-medium transition cursor-pointer"
            >
              Calendar
            </button>
          </div>
        </div>

        {/* Card 4: Screen Share & Presentation Room */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-5 shadow-sm transition flex flex-col justify-between">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <MonitorUp className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="font-bold text-base text-slate-900 dark:text-white">
                Screen Sharing
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Present decks, tabs, and full screens with low latency WebRTC.
              </p>
            </div>
          </div>

          <div className="pt-5">
            <button
              type="button"
              onClick={onOpenCreate}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <MonitorUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Launch & Present</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. SPOTLIGHT LIVE BANNER (IF ONGOING OR NEXT UPCOMING CALL) */}
      {spotlightMeeting && (
        <section aria-label="Spotlight Active Call">
          <div className="bg-slate-900 dark:bg-slate-900/90 text-white border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-md relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>{spotlightMeeting.status === 'ongoing' ? 'Live Now' : 'Up Next'}</span>
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {formatTime(spotlightMeeting.startTime || spotlightMeeting.scheduledDate)}
                  {spotlightMeeting.durationMinutes ? ` (${spotlightMeeting.durationMinutes} min)` : ''}
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-bold truncate">
                {spotlightMeeting.title}
              </h2>

              <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                <span>
                  Host: <strong className="text-slate-200">{spotlightMeeting.hostName || spotlightMeeting.host?.name || 'Host'}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono bg-slate-800 text-indigo-300 font-bold px-2 py-0.5 rounded text-xs tracking-wider">
                  Code: {spotlightMeeting.meetingCode}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleCopyCode(spotlightMeeting.meetingCode, e)}
                  className="text-slate-400 hover:text-white p-1 cursor-pointer transition flex items-center gap-1"
                  title="Copy Code"
                >
                  {copiedCode === spotlightMeeting.meetingCode ? (
                    <span className="text-emerald-400 flex items-center gap-1 text-[11px] font-semibold">
                      <Check className="w-3.5 h-3.5" /> Copied
                    </span>
                  ) : (
                    <span className="hover:text-slate-200 flex items-center gap-1 text-[11px]">
                      <Copy className="w-3.5 h-3.5" /> Copy Code
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setDetailsMeeting(spotlightMeeting)}
                className="px-4 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition cursor-pointer"
              >
                Details
              </button>
              <button
                type="button"
                onClick={() => handleJoin(spotlightMeeting.meetingId || spotlightMeeting.meetingCode)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>Join Call Now</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4. METRICS STRIP: CLEAN UNBOXED STATS */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3" aria-label="Meeting Statistics">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
            <Video className="w-4 h-4" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white leading-none">
              {todayList.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Today's Calls
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white leading-none">
              {upcomingList.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Upcoming Scheduled
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center font-bold">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white leading-none">
              {recordedMeetings.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
              AI Notes & Records
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white leading-none">
              {pendingInvites.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Pending Invites
            </div>
          </div>
        </div>
      </section>

      {/* 5. SEARCH & DISCOVERY BAR */}
      <section aria-label="Meeting Search">
        <DashboardSearch
          onSelectMeeting={(m) => setDetailsMeeting(m)}
          onSelectUser={() => navigate('/meetings/schedule')}
        />
      </section>

      {/* 6. MAIN WORKSPACE: STUDIO TIMELINE & POWER TOOLS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Meeting Studio Hub (8 Columns) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Segmented Filter Control & View Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 rounded-2xl shadow-xs">
            {/* Segmented Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('today')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'today'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>Today's Meetings</span>
                <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400 font-bold px-1.5 py-0.2 rounded">
                  {todayList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('upcoming')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'upcoming'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>Upcoming</span>
                <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-1.5 py-0.2 rounded">
                  {upcomingList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('recent')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'recent'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>History & Transcripts</span>
                <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-1.5 py-0.2 rounded">
                  {recentList.length}
                </span>
              </button>
            </div>

            {/* Quick Filter Input + Layout Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter calls..."
                  className="pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-32 sm:w-40"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewStyle('timeline')}
                  className={`p-1.5 rounded-md transition cursor-pointer ${
                    viewStyle === 'timeline'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewStyle('grid')}
                  className={`p-1.5 rounded-md transition cursor-pointer ${
                    viewStyle === 'grid'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Meeting Items List / Grid */}
          {loading ? (
            <div className="py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <LoadingSpinner size="md" text="Syncing scheduled meetings..." />
            </div>
          ) : displayedMeetings.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <CalendarCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                  {filterQuery
                    ? 'No matching meetings found'
                    : activeTab === 'today'
                    ? 'No meetings scheduled for today'
                    : activeTab === 'upcoming'
                    ? 'No upcoming scheduled meetings'
                    : 'No previous meetings on record'}
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  {filterQuery
                    ? `Try adjusting your filter query "${filterQuery}".`
                    : 'Get started by creating an instant meeting or planning a scheduled session.'}
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenCreate}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition cursor-pointer shadow-xs"
                >
                  Start Meeting Now
                </button>
              </div>
            </div>
          ) : viewStyle === 'timeline' ? (
            /* Timeline Style (Polished Executive Row) */
            <div className="space-y-2.5">
              {displayedMeetings.map((item) => {
                const meetingId = item._id || item.meetingId || item.meetingCode;
                const isHost = item.hostId === user?.firebaseUid;
                const isCancelled = item.status === 'cancelled';
                const hasSummary = Boolean(item.aiSummary?.summary);
                const hasRecordings = Boolean(item.recordings?.length);
                const participantCount = item.participants?.length || 1;

                // Time window calculations
                const nowMs = currentTime.getTime();
                const startMs = new Date(item.startTime || item.scheduledDate).getTime();
                const endMs = item.endTime
                  ? new Date(item.endTime).getTime()
                  : startMs + (item.durationMinutes || 45) * 60000;

                let statusBadgeText = 'Waiting to Start';
                let statusBadgeClass = 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60';
                let isEnded = false;
                let isLive = false;

                if (isCancelled) {
                  statusBadgeText = 'Cancelled';
                  statusBadgeClass = 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60';
                } else if (item.status === 'completed' || nowMs > endMs) {
                  isEnded = true;
                  statusBadgeText = 'Meeting Ended';
                  statusBadgeClass = 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800';
                } else if (item.status === 'ongoing' || (nowMs >= startMs - 5 * 60000 && nowMs <= endMs)) {
                  isLive = true;
                  statusBadgeText = 'Join Meeting';
                  statusBadgeClass = 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 font-bold';
                } else {
                  statusBadgeText = 'Upcoming / Waiting to Start';
                  statusBadgeClass = 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60';
                }

                const directUrl =
                  item.externalMeetingUrl ||
                  `${window.location.origin}/meet/${item.meetingCode || item.meetingId}`;

                return (
                  <div
                    key={meetingId}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                  >
                    {/* Left: Time & Information */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Time Column */}
                      <div className="text-left sm:text-center sm:w-20 shrink-0 pt-0.5">
                        <span className="block text-xs font-bold text-slate-900 dark:text-white font-mono">
                          {formatTime(item.startTime || item.scheduledDate)}
                        </span>
                        <span className="block text-[10px] text-slate-400 font-medium">
                          {item.durationMinutes || 45} mins
                        </span>
                      </div>

                      {/* Title & Metadata */}
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate max-w-sm">
                            {item.title}
                          </h4>

                          {/* Status Badge */}
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 ${statusBadgeClass}`}
                          >
                            {isLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                            <span>{statusBadgeText}</span>
                          </span>

                          {item.meetingProvider === 'external' && (
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 px-1.5 py-0.2 rounded">
                              External Link
                            </span>
                          )}

                          {hasSummary && (
                            <span className="text-[10px] font-semibold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950 px-1.5 py-0.2 rounded flex items-center gap-1">
                              <Sparkles className="w-3 h-3" /> AI Summary
                            </span>
                          )}

                          {hasRecordings && (
                            <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950 px-1.5 py-0.2 rounded flex items-center gap-1">
                              <Play className="w-3 h-3" /> Recorded
                            </span>
                          )}
                        </div>

                        {/* Unboxed Metadata with dot separators */}
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                          <span>Host: {item.hostName || item.host?.name || 'Host'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-1 font-medium">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            <span>{participantCount} attendee{participantCount > 1 ? 's' : ''}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/80 px-1.5 py-0.2 rounded">
                            {item.meetingCode}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyCode(item.meetingCode, e)}
                            className="p-1 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition"
                            title="Copy 6-digit code"
                          >
                            {copiedCode === item.meetingCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setDetailsMeeting(item)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition cursor-pointer"
                      >
                        Details
                      </button>

                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            if (item.meetingProvider === 'external' && item.externalMeetingUrl) {
                              window.location.href = item.externalMeetingUrl;
                            } else {
                              handleJoin(item.meetingId || item.meetingCode);
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shadow-xs ${
                            isEnded
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20'
                          }`}
                        >
                          <span>{isEnded ? 'Reopen' : 'Join Meeting'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}

                      {/* Host Actions */}
                      {isHost && !isCancelled && !isEnded && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            title="Edit meeting"
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Cancel meeting "${item.title}"?`)) {
                                handleCancel(item.meetingId || item._id);
                              }
                            }}
                            title="Cancel meeting"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Grid View */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedMeetings.map((m) => (
                <MeetingCard
                  key={m._id || m.meetingId || m.meetingCode}
                  meeting={m}
                  currentUser={user}
                  isToday={activeTab === 'today'}
                  isRecent={activeTab === 'recent'}
                  onJoin={handleJoin}
                  onDetails={setDetailsMeeting}
                  onEdit={handleEdit}
                  onCancel={handleCancel}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Quick 6-Digit Launcher, Invitations, & AI Transcripts (4 Columns) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Section 1: Quick 6-Digit Code Dial / Joiner Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <LogIn className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Quick Code Launcher</span>
              </h3>
              <span className="text-[10px] text-slate-400">6 digits</span>
            </div>

            <div className="space-y-2">
              <div className="relative">
                <input
                  type="text"
                  maxLength={6}
                  value={inlineCode}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '');
                    setInlineCode(val);
                    if (inlineError) setInlineError('');
                  }}
                  placeholder="000000"
                  className="w-full text-center text-lg tracking-[0.35em] font-mono font-extrabold py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              {/* Quick Dial Pad (0-9, Clear, Paste) */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => {
                      if (inlineCode.length < 6) {
                        setInlineCode((prev) => prev + digit);
                        if (inlineError) setInlineError('');
                      }
                    }}
                    className="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-mono font-bold text-xs transition cursor-pointer"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setInlineCode('')}
                  className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 text-[10px] font-bold transition cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (inlineCode.length < 6) {
                      setInlineCode((prev) => prev + '0');
                      if (inlineError) setInlineError('');
                    }
                  }}
                  className="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-mono font-bold text-xs transition cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handlePasteCode}
                  className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-700 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold transition cursor-pointer"
                >
                  Paste
                </button>
              </div>

              <button
                type="button"
                disabled={joiningInline || !inlineCode.trim()}
                onClick={handleInlineJoinSubmit}
                className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold text-xs transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer mt-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Jump Into Room</span>
              </button>
            </div>
          </div>

          {/* Section 2: Pending Invitations Tray */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Invitations</span>
              </h3>
              <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 px-1.5 py-0.2 rounded">
                {pendingInvites.length}
              </span>
            </div>

            {pendingInvites.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                No pending meeting invitations.
              </p>
            ) : (
              <div className="space-y-2.5 pt-1">
                {pendingInvites.slice(0, 3).map((inv) => (
                  <div
                    key={inv._id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs space-y-2"
                  >
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white truncate">
                        {inv.meeting?.title || 'Meeting Invitation'}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        From {inv.sender?.name || 'Host'} · {formatDate(inv.meeting?.scheduledDate || inv.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={respondingInviteId === inv._id}
                        onClick={() => handleInviteResponse(inv._id, 'accepted')}
                        className="flex-1 py-1 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition cursor-pointer disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={respondingInviteId === inv._id}
                        onClick={() => handleInviteResponse(inv._id, 'declined')}
                        className="py-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-[11px] hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: AI Transcripts & Summaries Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                <span>AI Meeting Notes</span>
              </h3>
              <Link
                to="/history"
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                All History
              </Link>
            </div>

            {recordedMeetings.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                Transcripts and AI summaries will appear here after live sessions.
              </p>
            ) : (
              <div className="space-y-2 pt-1">
                {recordedMeetings.map((item) => (
                  <div
                    key={item._id || item.meetingId}
                    onClick={() => setDetailsMeeting(item)}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs space-y-0.5 hover:border-violet-400/50 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white truncate max-w-[170px]">
                        {item.title}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <p className="text-[10px] text-slate-400">
                      {formatDate(item.startTime || item.scheduledDate)} · Code: {item.meetingCode}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 4: Quick Navigation Hub */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-xs">
            <div className="space-y-0.5 text-xs">
              <button
                type="button"
                onClick={() => navigate('/calendar')}
                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold transition cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Calendar Schedule</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/history')}
                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold transition cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-violet-500" />
                  <span>Meeting History & Recordings</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold transition cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Audio & Video Settings</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Global Modals for Details and Editing */}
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
