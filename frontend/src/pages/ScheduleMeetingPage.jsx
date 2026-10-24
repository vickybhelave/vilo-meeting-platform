import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  KeyRound,
  Users,
  Shield,
  Share2,
  MessageSquare,
  Globe,
  Video,
  ExternalLink,
  Check,
  Copy,
  ArrowLeft,
  Mail,
  AlertCircle,
  Bell,
  Sparkles,
  Link as LinkIcon,
  CheckCircle2,
  XCircle,
  Send,
  CalendarDays,
  UserCheck,
  Repeat,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useMeetings } from '../hooks/useMeetings.js';
import UserSearchSelect from '../components/UserSearchSelect.jsx';
import { formatDate, formatTime } from '../utils/dateFormatter.js';
import { RecurrenceSelector } from '../components/calendar/RecurrenceSelector.jsx';
import { ConflictReviewModal } from '../components/calendar/ConflictReviewModal.jsx';
import ReminderSelector from '../components/ReminderSelector.jsx';

const COMMON_TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST) - Asia/Kolkata' },
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
  { value: 'America/New_York', label: 'Eastern Time (ET) - America/New_York' },
  { value: 'America/Chicago', label: 'Central Time (CT) - America/Chicago' },
  { value: 'America/Denver', label: 'Mountain Time (MT) - America/Denver' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT) - America/Los_Angeles' },
  { value: 'Europe/London', label: 'Greenwich Mean Time / BST - Europe/London' },
  { value: 'Europe/Paris', label: 'Central European Time (CET) - Europe/Paris' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (GST) - Asia/Dubai' },
  { value: 'Asia/Singapore', label: 'Singapore Standard Time (SGT) - Asia/Singapore' },
  { value: 'Asia/Tokyo', label: 'Japan Standard Time (JST) - Asia/Tokyo' },
  { value: 'Australia/Sydney', label: 'Australian Eastern Time (AET) - Australia/Sydney' },
];

export const ScheduleMeetingPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { scheduleMeeting } = useMeetings();

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:45');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [timeZone, setTimeZone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    } catch {
      return 'Asia/Kolkata';
    }
  });

  // Meeting Mode
  const [meetingProvider, setMeetingProvider] = useState('builtin'); // 'builtin' | 'external'
  const [externalMeetingUrl, setExternalMeetingUrl] = useState('');

  // Security & Settings
  const [passcode, setPasscode] = useState('');
  const [selectedInvitees, setSelectedInvitees] = useState([]);
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [participantScreenShare, setParticipantScreenShare] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [reminders, setReminders] = useState([{ minutesBefore: 10, unit: 'minute', value: 10 }]);

  // Status & Success state
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdMeeting, setCreatedMeeting] = useState(null);
  const [copied, setCopied] = useState(null);
  const [recurrence, setRecurrence] = useState({ pattern: 'none', summary: 'Does not repeat' });
  const [detectedConflicts, setDetectedConflicts] = useState([]);
  const [showConflictModal, setShowConflictModal] = useState(false);

  const durationOptions = [15, 30, 45, 60, 90, 120];

  // Auto calculate End Time when Start Time or Duration changes
  useEffect(() => {
    if (!startTime) return;
    const [hours, mins] = startTime.split(':').map(Number);
    const totalMins = hours * 60 + mins + Number(durationMinutes);
    const endH = Math.floor(totalMins / 60) % 24;
    const endM = totalMins % 60;
    const pad = (n) => String(n).padStart(2, '0');
    setEndTime(`${pad(endH)}:${pad(endM)}`);
  }, [startTime, durationMinutes]);

  const generateRandomPasscode = () => {
    const num = Math.floor(100000 + Math.random() * 900000).toString();
    setPasscode(num);
  };

  const handleSubmit = async (e, skipConflicts = false) => {
    if (e) e.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('Please enter a meeting title');
      return;
    }

    if (!date || !startTime) {
      setFormError('Please select a valid date and start time');
      return;
    }

    if (meetingProvider === 'external') {
      const urlPattern = /^https?:\/\/.+/i;
      if (!externalMeetingUrl.trim() || !urlPattern.test(externalMeetingUrl.trim())) {
        setFormError('Please enter a valid external meeting URL (e.g. Google Meet or Zoom link)');
        return;
      }
    }

    setLoading(true);

    try {
      const startDateTime = new Date(`${date}T${startTime}:00`);
      if (isNaN(startDateTime.getTime())) {
        setFormError('Invalid meeting date or time.');
        return;
      }
      if (startDateTime.getTime() < Date.now() - 60000) {
        setFormError('You cannot schedule a meeting in the past. Please select a future date and time.');
        return;
      }
      const endDateTime = new Date(`${date}T${endTime}:00`);

      const meetingPayload = {
        title: title.trim(),
        description: description.trim(),
        scheduledDate: startDateTime,
        startTime: startDateTime,
        endTime: endDateTime,
        startDateTime,
        endDateTime,
        durationMinutes: Number(durationMinutes),
        timeZone,
        meetingProvider,
        externalMeetingUrl: externalMeetingUrl.trim(),
        passcode: passcode.trim(),
        reminders,
        reminderMinutesBefore: reminders.length > 0 ? reminders[0].minutesBefore : 0,
        sendReminders: reminders.length > 0,
        invitees: selectedInvitees,
        recurrence,
        skipConflicts,
        settings: {
          waitingRoom,
          participantScreenShare,
          chatEnabled,
        },
      };

      const result = await scheduleMeeting(meetingPayload);
      setCreatedMeeting(result);
    } catch (err) {
      console.error('Schedule meeting error:', err);
      const conflictList =
        err.conflicts ||
        err.response?.data?.conflicts ||
        err.response?.data?.data?.conflicts;

      if (conflictList && conflictList.length > 0) {
        setDetectedConflicts(conflictList);
        setShowConflictModal(true);
      } else {
        setFormError(typeof err === 'string' ? err : err.response?.data?.message || err.message || 'Failed to schedule meeting');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = () => {
    if (!createdMeeting) return;
    navigator.clipboard.writeText(createdMeeting.meetingCode);
    setCopied('code');
    setTimeout(() => setCopied(null), 2000);
  };

  const handleCopyLink = () => {
    if (!createdMeeting) return;
    const url =
      createdMeeting.externalMeetingUrl ||
      `${window.location.origin}/meet/${createdMeeting.meetingCode || createdMeeting.meetingId}`;
    navigator.clipboard.writeText(url);
    setCopied('url');
    setTimeout(() => setCopied(null), 2000);
  };

  const handleReset = () => {
    setTitle('');
    setDescription('');
    setPasscode('');
    setSelectedInvitees([]);
    setCreatedMeeting(null);
    setFormError('');
  };

  return (
    <div className="max-w-4xl mx-auto pb-16 space-y-6 font-sans">
      {/* Top Breadcrumb & Calendar Navigation */}
      <div className="flex items-center justify-between pb-1">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/calendar')}
          className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>View Calendar Schedule</span>
        </button>
      </div>

      {!createdMeeting ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs space-y-7">
          {/* Section Header */}
          <div className="flex items-start gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/25">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Schedule a Meeting
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configure agenda, set schedule, invite participants by email, and send calendar invites with .ics attachments.
              </p>
            </div>
          </div>

          {formError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* 1. HOST IDENTITY BADGE */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Meeting Host & Sender Identity
                  </span>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {user?.name || 'Vicky Bhelave'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {user?.email || 'bhelavevicky66@gmail.com'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2 py-1 rounded-md self-start sm:self-auto">
                Authorized Organizer
              </span>
            </div>

            {/* 2. TITLE & AGENDA */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Meeting Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Strategy Discussion & Sprint Planning"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Meeting Description / Agenda (Optional)
                </label>
                <textarea
                  rows="3"
                  placeholder="Outline key discussion topics, links, or expectations for participants..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none transition"
                />
              </div>
            </div>

            {/* 3. DATE, TIME, DURATION, AND TIME ZONE */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-500" />
                <span>Date, Time & Time Zone</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Meeting Date *
                  </label>
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    value={date}
                    onChange={(e) => {
                      const todayStr = new Date().toISOString().split('T')[0];
                      if (e.target.value < todayStr) {
                        setFormError('You cannot schedule a meeting in the past. Please select a future date and time.');
                        setDate(todayStr);
                      } else {
                        setDate(e.target.value);
                        setFormError('');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    End Time (Auto)
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Duration Presets */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                  Duration
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {durationOptions.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        durationMinutes === mins
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {mins} mins
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Zone Selector */}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Time Zone</span>
                </label>
                <select
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                  {!COMMON_TIMEZONES.some((tz) => tz.value === timeZone) && (
                    <option value={timeZone}>{timeZone}</option>
                  )}
                </select>
              </div>

              {/* Recurrence Selector */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80">
                <div className="flex items-center gap-2.5">
                  <Repeat className="w-4 h-4 text-indigo-500 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">Repeat Meeting</span>
                    <span className="text-[11px] text-slate-400">Set schedule recurrence for ongoing syncs</span>
                  </div>
                </div>
                <RecurrenceSelector
                  value={recurrence}
                  onChange={setRecurrence}
                  startDate={new Date(`${date}T${startTime}:00`)}
                />
              </div>
            </div>

            {/* 4. MEETING TYPE: MODE A (EXTERNAL PROVIDER) vs MODE B (BUILT-IN WEBRTC) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <Video className="w-4 h-4 text-indigo-500" />
                <span>Meeting Type & Video Room</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Mode B: Built-in Video Meeting */}
                <label
                  onClick={() => setMeetingProvider('builtin')}
                  className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                    meetingProvider === 'builtin'
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="meetingProvider"
                    value="builtin"
                    checked={meetingProvider === 'builtin'}
                    onChange={() => setMeetingProvider('builtin')}
                    className="mt-1 text-indigo-600"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Built-in Video Room (WebRTC)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Generates a secure 6-digit room with native real-time audio, video, screen share, and chat.
                    </p>
                  </div>
                </label>

                {/* Mode A: Existing Meeting Provider */}
                <label
                  onClick={() => setMeetingProvider('external')}
                  className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                    meetingProvider === 'external'
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="meetingProvider"
                    value="external"
                    checked={meetingProvider === 'external'}
                    onChange={() => setMeetingProvider('external')}
                    className="mt-1 text-indigo-600"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      External Meeting Provider
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Use existing Google Meet, Zoom, or Teams URL. The exact link will be emailed to attendees.
                    </p>
                  </div>
                </label>
              </div>

              {/* External URL Input if Mode A selected */}
              {meetingProvider === 'external' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <LinkIcon className="w-3.5 h-3.5 text-indigo-500" />
                    <span>External Meeting URL *</span>
                  </label>
                  <input
                    type="url"
                    required={meetingProvider === 'external'}
                    placeholder="https://meet.google.com/abc-defg-hij or https://zoom.us/j/123456789"
                    value={externalMeetingUrl}
                    onChange={(e) => setExternalMeetingUrl(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>
                    A unique 6-digit numeric code will be assigned to this room automatically upon scheduling.
                  </span>
                </div>
              )}
            </div>

            {/* 5. PASSCODE SECURITY */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  <span>Meeting Passcode (Optional)</span>
                </label>
                <button
                  type="button"
                  onClick={generateRandomPasscode}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                >
                  Generate Passcode
                </button>
              </div>

              <input
                type="text"
                placeholder="e.g. 583921 (Optional passcode required for room entry)"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
              />
            </div>

            {/* 6. PARTICIPANTS SEARCH & ADD */}
            <div className="space-y-2">
              <UserSearchSelect
                selectedUsers={selectedInvitees}
                onSelectedChange={setSelectedInvitees}
              />
            </div>

            {/* 7. NOTIFICATIONS & ROOM PREFERENCES */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Reminders & In-Room Controls
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* 15-Minute Reminder */}
                {/* Reminders Configuration */}
                <div className="col-span-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <ReminderSelector
                    reminders={reminders}
                    onChange={setReminders}
                  />
                </div>

                {/* Waiting Room */}
                <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <Shield className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">Waiting Room</p>
                      <p className="text-[10px] text-slate-400">Host approval</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={waitingRoom}
                    onChange={(e) => setWaitingRoom(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </label>

                {/* Screen Share */}
                <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <Share2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">Screen Share</p>
                      <p className="text-[10px] text-slate-400">Allowed for all</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={participantScreenShare}
                    onChange={(e) => setParticipantScreenShare(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </label>

                {/* In-Room Chat */}
                <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <MessageSquare className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">Meeting Chat</p>
                      <p className="text-[10px] text-slate-400">Enabled</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={chatEnabled}
                    onChange={(e) => setChatEnabled(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* 8. SUBMISSION BUTTONS */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="px-5 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !title.trim()}
                className="px-6 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-md shadow-indigo-600/25 disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{loading ? 'Sending Invitations...' : 'Schedule & Send Invitations'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* CONFIRMATION & EMAIL DELIVERY REPORT STATE */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-md space-y-6 text-center animate-fadeIn">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-xs">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Meeting Scheduled & Invitations Dispatched
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg mx-auto">
              Your meeting is saved. Email invitations with calendar attachments (.ics) and room access links have been processed.
            </p>
          </div>

          {/* 6-Digit Code & Meeting URL Card */}
          <div className="max-w-xl mx-auto bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 text-left space-y-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                6-Digit Meeting Code
              </span>
              <div className="flex items-center justify-between mt-1">
                <span className="text-3xl font-mono font-extrabold text-indigo-600 dark:text-indigo-400 tracking-wider">
                  {createdMeeting.meetingCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copied === 'code' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Title:</span>
                <strong className="text-slate-900 dark:text-white">{createdMeeting.title}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Date & Time:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {formatDate(createdMeeting.scheduledDate || createdMeeting.startTime)} at{' '}
                  {formatTime(createdMeeting.startTime || createdMeeting.scheduledDate)} (
                  {createdMeeting.timeZone || timeZone})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Host:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {createdMeeting.hostName || user?.name} ({createdMeeting.hostEmail || user?.email})
                </span>
              </div>
              {createdMeeting.passcode && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Passcode:</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {createdMeeting.passcode}
                  </span>
                </div>
              )}
            </div>

            {/* Email Delivery Report Box */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700/80">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Email Invitations Delivery Status</span>
                </span>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {createdMeeting.emailDelivery?.sent ?? 0} Sent
                  {createdMeeting.emailDelivery?.failed ? ` (${createdMeeting.emailDelivery.failed} Failed)` : ''}
                </span>
              </div>

              {selectedInvitees.length > 0 ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {selectedInvitees.map((p, i) => {
                    const rawEmail = typeof p === 'string' ? p : p.email;
                    const email = rawEmail?.toLowerCase().trim();
                    const name = typeof p === 'object' && p.name ? p.name : email?.split('@')[0];
                    const detail = createdMeeting.emailDelivery?.details?.find(
                      (d) => d.email?.toLowerCase().trim() === email
                    );
                    const isFailed = detail?.status === 'failed';
                    const isSent = detail?.status === 'sent';

                    return (
                      <div
                        key={email || i}
                        className={`flex items-center justify-between text-[11px] p-2 rounded-lg border transition ${
                          isFailed
                            ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/60'
                        }`}
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[220px]">
                          {name} ({email})
                        </span>
                        {isFailed ? (
                          <span
                            className="text-rose-600 dark:text-rose-400 flex items-center gap-1 font-semibold text-[10px]"
                            title={detail?.error || 'Delivery failed'}
                          >
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[120px]">{detail?.error || 'Failed'}</span>
                          </span>
                        ) : isSent ? (
                          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold text-[10px]">
                            <Check className="w-3 h-3 shrink-0" />
                            <span>Sent via {detail?.provider === 'resend' ? 'Resend' : 'Email'}</span>
                          </span>
                        ) : (
                          <span className="text-slate-500 flex items-center gap-1 font-medium text-[10px]">
                            Dispatched
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">
                  No participants were selected to email. You can copy the link below to invite guests manually.
                </p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="max-w-xl mx-auto flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {copied === 'url' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span>Meeting Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Meeting URL</span>
                </>
              )}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Schedule Another
              </button>

              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Dashboard
              </button>

              <button
                type="button"
                onClick={() => {
                  if (createdMeeting.meetingProvider === 'external' && createdMeeting.externalMeetingUrl) {
                    window.location.href = createdMeeting.externalMeetingUrl;
                  } else {
                    navigate(`/meet/${createdMeeting.meetingId || createdMeeting.meetingCode}`);
                  }
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 cursor-pointer"
              >
                <span>Join Meeting</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {showConflictModal && (
        <ConflictReviewModal
          isOpen={showConflictModal}
          onClose={() => setShowConflictModal(false)}
          conflicts={detectedConflicts}
          onSkipConflicts={() => {
            setShowConflictModal(false);
            handleSubmit(null, true);
          }}
          onAdjustSchedule={() => {
            setShowConflictModal(false);
          }}
        />
      )}
    </div>
  );
};

export default ScheduleMeetingPage;
