import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Calendar,
  Clock,
  Users,
  Lock,
  Globe,
  AlignLeft,
  Tag,
  Repeat,
  Check,
  ChevronDown,
  Video,
  Target,
  CheckSquare,
  MapPin,
  Sparkles,
  Moon,
  AlertCircle,
  Bell,
  Sliders,
  Flag,
  Shield,
} from 'lucide-react';
import UserSearchSelect from '../UserSearchSelect.jsx';
import { RecurrenceSelector } from './RecurrenceSelector.jsx';
import { ConflictReviewModal } from './ConflictReviewModal.jsx';
import ReminderSelector from '../ReminderSelector.jsx';

const CALENDAR_COLORS = [
  { id: '#039be5', label: 'Peacock (Blue)' },
  { id: '#10b981', label: 'Emerald (Green)' },
  { id: '#6366f1', label: 'Indigo' },
  { id: '#8b5cf6', label: 'Purple' },
  { id: '#f59e0b', label: 'Amber (Yellow)' },
  { id: '#ef4444', label: 'Coral (Red)' },
  { id: '#ec4899', label: 'Pink' },
  { id: '#64748b', label: 'Slate' },
];

const GOAL_SUGGESTIONS = [
  { title: 'Morning Exercise', category: 'Health & Fitness', duration: 45 },
  { title: 'DSA Practice', category: 'Coding & Career', duration: 60 },
  { title: 'English Practice', category: 'Learning', duration: 30 },
  { title: 'Complete a Project', category: 'Productivity', duration: 90 },
];

export const CreateEventModal = ({
  isOpen,
  onClose,
  initialDate,
  initialHour = 9,
  initialMinutes = 0,
  initialEventType = 'meeting',
  initialTitle = '',
  initialDuration = 60,
  onSchedule,
}) => {
  // Active event type tab
  const [activeTab, setActiveTab] = useState('meeting');

  // Common fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => {
    const d = initialDate || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [startTime, setStartTime] = useState(() => {
    return `${String(initialHour).padStart(2, '0')}:${String(initialMinutes).padStart(2, '0')}`;
  });
  const [duration, setDuration] = useState(60);
  const [selectedColor, setSelectedColor] = useState('#039be5');
  const [reminders, setReminders] = useState([{ minutesBefore: 10, unit: 'minute', value: 10 }]);
  const [recurrence, setRecurrence] = useState({ pattern: 'none', summary: 'Does not repeat' });

  // Meeting-specific
  const [passcode, setPasscode] = useState('');
  const [selectedInvitees, setSelectedInvitees] = useState([]);
  const [privacy, setPrivacy] = useState('default');
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [participantScreenShare, setParticipantScreenShare] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);

  // Goal-specific
  const [goalStatus, setGoalStatus] = useState('not_started'); // 'not_started' | 'in_progress' | 'completed'
  const [progress, setProgress] = useState(0);
  const [goalCategory, setGoalCategory] = useState('Health & Fitness');

  // Task-specific
  const [taskStatus, setTaskStatus] = useState('pending'); // 'pending' | 'completed'
  const [priority, setPriority] = useState('medium'); // 'low' | 'medium' | 'high'
  const [dueTime, setDueTime] = useState('');

  // Event-specific
  const [location, setLocation] = useState('');
  const [hasVideoMeeting, setHasVideoMeeting] = useState(false);

  // Focus Time-specific
  const [availabilityStatus, setAvailabilityStatus] = useState('busy'); // 'busy' | 'available'
  const [isPrivate, setIsPrivate] = useState(true);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detectedConflicts, setDetectedConflicts] = useState([]);
  const [showConflictModal, setShowConflictModal] = useState(false);

  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  // Update form whenever modal is opened
  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      const currentTodayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      let d = initialDate || now;
      let dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

      // Block past dates: if initialDate is in the past, reset to today
      if (dStr < currentTodayStr) {
        dStr = currentTodayStr;
      }
      setDate(dStr);

      let h = initialHour;
      let m = initialMinutes;
      // Block past time on current day: if requested time has passed today, move to next slot
      if (dStr === currentTodayStr) {
        const slotTime = new Date(`${dStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
        if (slotTime.getTime() <= now.getTime()) {
          const nextSlot = new Date(now.getTime() + 15 * 60000);
          h = nextSlot.getHours();
          m = Math.ceil(nextSlot.getMinutes() / 15) * 15;
          if (m >= 60) {
            h = (h + 1) % 24;
            m = 0;
          }
        }
      }
      setStartTime(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);

      // Set initial type tab and default color
      const typeTab = initialEventType === 'booking' ? 'meeting' : (initialEventType || 'meeting');
      setActiveTab(typeTab);
      setTitle(initialTitle || '');
      setDuration(initialDuration || 60);

      if (typeTab === 'meeting') setSelectedColor('#039be5');
      else if (typeTab === 'goal') setSelectedColor('#10b981');
      else if (typeTab === 'task') setSelectedColor('#6366f1');
      else if (typeTab === 'event') setSelectedColor('#f59e0b');
      else if (typeTab === 'focus') setSelectedColor('#8b5cf6');

      setError('');
      setDetectedConflicts([]);
      setShowConflictModal(false);
    }
  }, [isOpen, initialDate, initialHour, initialMinutes, initialEventType, initialTitle, initialDuration]);

  // Handle Tab Switch & update default colors
  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setError('');
    if (newTab === 'meeting') setSelectedColor('#039be5');
    else if (newTab === 'goal') setSelectedColor('#10b981');
    else if (newTab === 'task') setSelectedColor('#6366f1');
    else if (newTab === 'event') setSelectedColor('#f59e0b');
    else if (newTab === 'focus') setSelectedColor('#8b5cf6');
  };

  if (!isOpen) return null;

  // Compute end time string
  const getEndTime = () => {
    const [h, m] = startTime.split(':').map(Number);
    const totalMins = h * 60 + m + Number(duration);
    const endH = Math.floor(totalMins / 60) % 24;
    const endM = totalMins % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  };

  const handleEndTimeChange = (newEndTime) => {
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = newEndTime.split(':').map(Number);
    let diff = endH * 60 + endM - (startH * 60 + startM);
    if (diff < 15) diff = 15;
    setDuration(diff);
  };

  const handleSubmit = async (e, skipConflicts = false) => {
    if (e) e.preventDefault();
    if (!title.trim()) {
      setError(`Please enter a title for this ${activeTab}`);
      return;
    }

    // Revalidate past date and past time on submission
    const scheduledDateTime = new Date(`${date}T${startTime}:00`);
    const now = Date.now();
    if (isNaN(scheduledDateTime.getTime())) {
      setError('Invalid date or time.');
      return;
    }
    if (scheduledDateTime.getTime() < now - 60000) {
      setError('You cannot schedule an item in the past. Please select a future date and time.');
      return;
    }

    const endDateTime = new Date(scheduledDateTime.getTime() + Number(duration) * 60000);

    setLoading(true);
    setError('');

    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        scheduledDate: scheduledDateTime,
        startTime: scheduledDateTime,
        endTime: endDateTime,
        durationMinutes: Number(duration),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        reminders,
        reminderMinutesBefore: reminders.length > 0 ? reminders[0].minutesBefore : 0,
        sendReminders: reminders.length > 0,
        passcode: activeTab === 'meeting' ? passcode.trim() : '',
        color: selectedColor,
        privacy: activeTab === 'focus' ? 'busy_only' : privacy,
        recurrence,
        skipConflicts,
        eventType: activeTab,
        // Goal
        goalStatus: activeTab === 'goal' ? goalStatus : undefined,
        progress: activeTab === 'goal' ? Number(progress) : undefined,
        goalCategory: activeTab === 'goal' ? goalCategory : undefined,
        // Task
        taskStatus: activeTab === 'task' ? taskStatus : undefined,
        priority: activeTab === 'task' ? priority : undefined,
        dueDate: activeTab === 'task' && dueTime ? new Date(`${date}T${dueTime}:00`) : undefined,
        // Event
        location: activeTab === 'event' ? location.trim() : undefined,
        hasVideoMeeting: activeTab === 'event' ? hasVideoMeeting : activeTab === 'meeting',
        // Focus Time
        availabilityStatus: activeTab === 'focus' ? availabilityStatus : 'busy',
        isPrivate: activeTab === 'focus' ? isPrivate : false,
        // Invitees
        invitees: activeTab === 'meeting' || activeTab === 'event' ? selectedInvitees : [],
        settings: {
          waitingRoom: activeTab === 'meeting' ? waitingRoom : false,
          participantScreenShare: activeTab === 'meeting' ? participantScreenShare : true,
          chatEnabled: activeTab === 'meeting' ? chatEnabled : true,
        },
      };

      const created = await onSchedule(payload);
      if (created?.emailDelivery?.failed > 0) {
        const failure = created.emailDelivery.details?.find((d) => d.status === 'failed');
        alert(`Item scheduled!\n\nEmail notice: ${failure?.error || 'Some emails could not be delivered.'}`);
      }
      onClose();
    } catch (err) {
      console.error('Schedule error:', err);
      const conflictList =
        err.conflicts ||
        err.response?.data?.conflicts ||
        err.response?.data?.data?.conflicts;

      if (conflictList && conflictList.length > 0) {
        setDetectedConflicts(conflictList);
        setShowConflictModal(true);
      } else {
        setError(typeof err === 'string' ? err : err.response?.data?.message || err.message || 'Failed to save');
      }
    } finally {
      setLoading(false);
    }
  };

  const TAB_CONFIGS = [
    { id: 'meeting', label: 'Meeting', icon: Video, color: 'text-blue-600', activeBg: 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-700 dark:text-blue-300' },
    { id: 'goal', label: 'Goal', icon: Target, color: 'text-emerald-600', activeBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-700 dark:text-emerald-300' },
    { id: 'task', label: 'Task', icon: CheckSquare, color: 'text-indigo-600', activeBg: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-600 text-indigo-700 dark:text-indigo-300' },
    { id: 'event', label: 'Event', icon: Calendar, color: 'text-amber-600', activeBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-600 text-amber-700 dark:text-amber-300' },
    { id: 'focus', label: 'Focus Time', icon: Moon, color: 'text-purple-600', activeBg: 'bg-purple-50 dark:bg-purple-950/60 border-purple-600 text-purple-700 dark:text-purple-300' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top colored strip */}
        <div
          className="h-3 w-full transition-colors duration-200"
          style={{ backgroundColor: selectedColor }}
        />

        {/* Google Calendar-Style Top Tab Bar */}
        <div className="flex items-center px-4 sm:px-6 pt-4 border-b border-slate-100 dark:border-slate-800 gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
          {TAB_CONFIGS.map((t) => {
            const IconComp = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer border ${
                  isActive
                    ? t.activeBg
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <IconComp className={`w-3.5 h-3.5 ${isActive ? '' : 'text-slate-400'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Form Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Top row with Title & Close */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError('');
                }}
                placeholder={
                  activeTab === 'meeting'
                    ? 'Add meeting title'
                    : activeTab === 'goal'
                    ? 'Goal title (e.g. Morning Exercise)'
                    : activeTab === 'task'
                    ? 'Task title'
                    : activeTab === 'event'
                    ? 'Event title'
                    : 'Focus Time (e.g. Coding / Study)'
                }
                className="w-full text-2xl font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 bg-transparent border-0 border-b-2 border-transparent focus:border-blue-500 focus:outline-hidden transition pb-1"
                autoFocus
              />
              {error && <p className="text-xs font-medium text-rose-500 mt-1">{error}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick suggestions for GOAL */}
          {activeTab === 'goal' && (
            <div className="space-y-1.5 p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Popular Goal Suggestions:
              </span>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {GOAL_SUGGESTIONS.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTitle(s.title);
                      setGoalCategory(s.category);
                      setDuration(s.duration);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/60 transition shadow-2xs"
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Date, Time & Duration row */}
          <div className="flex items-start gap-3 text-slate-700 dark:text-slate-300">
            <Clock className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={date}
                  min={todayStr}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val < todayStr) {
                      setError('You cannot schedule in the past. Please select a future date.');
                      setDate(todayStr);
                    } else {
                      setDate(val);
                      setError('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
                />
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    const newTime = e.target.value;
                    setStartTime(newTime);
                    const checkDt = new Date(`${date}T${newTime}:00`);
                    if (checkDt.getTime() < Date.now() - 60000) {
                      setError('You cannot schedule in the past. Please select a future date and time.');
                    } else {
                      setError('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
                />
                <span className="text-slate-400 font-medium">–</span>
                <input
                  type="time"
                  value={getEndTime()}
                  onChange={(e) => handleEndTimeChange(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-blue-500"
                />
              </div>

              {/* Quick duration presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[15, 30, 45, 60, 90, 120].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDuration(mins)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg transition cursor-pointer ${
                      Number(duration) === mins
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {mins < 60 ? `${mins}m` : mins === 60 ? '1 hr' : `${mins / 60} hrs`}
                  </button>
                ))}
              </div>

              {/* Repeat Dropdown */}
              <div className="pt-1.5 flex items-center gap-2">
                <Repeat className="w-4 h-4 text-slate-400 shrink-0" />
                <RecurrenceSelector
                  value={recurrence}
                  onChange={setRecurrence}
                  startDate={new Date(`${date}T${startTime}:00`)}
                />
              </div>
            </div>
          </div>

          {/* TYPE-SPECIFIC SECTIONS */}

          {/* 1. GOAL STATUS & PROGRESS */}
          {activeTab === 'goal' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-emerald-600" />
                  Goal Progress & Status
                </span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  {progress}%
                </span>
              </div>

              {/* Progress Slider */}
              <div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={progress}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setProgress(val);
                    if (val === 100) setGoalStatus('completed');
                    else if (val > 0) setGoalStatus('in_progress');
                    else setGoalStatus('not_started');
                  }}
                  className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                />
              </div>

              {/* Status Radio Buttons */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {[
                  { id: 'not_started', label: 'Not Started' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'completed', label: 'Completed' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setGoalStatus(st.id);
                      if (st.id === 'completed') setProgress(100);
                      else if (st.id === 'not_started') setProgress(0);
                      else if (progress === 0) setProgress(50);
                    }}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition text-center ${
                      goalStatus === st.id
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-500 shadow-2xs'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2. TASK PRIORITY & DUE TIME */}
          {activeTab === 'task' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Flag className="w-4 h-4 text-indigo-600" />
                  Priority & Completion
                </span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskStatus === 'completed'}
                    onChange={(e) => setTaskStatus(e.target.checked ? 'completed' : 'pending')}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mark Completed
                  </span>
                </label>
              </div>

              {/* Priority Selectors */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'low', label: 'Low Priority', color: 'text-slate-600 border-slate-300' },
                  { id: 'medium', label: 'Medium', color: 'text-amber-600 border-amber-400' },
                  { id: 'high', label: 'High Priority', color: 'text-rose-600 border-rose-400' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriority(p.id)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition text-center ${
                      priority === p.id
                        ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 border-indigo-500 shadow-2xs font-bold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Deadline */}
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Deadline (Optional):</span>
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {/* 3. EVENT LOCATION & VIDEO MEETING TOGGLE */}
          {activeTab === 'event' && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <MapPin className="w-5 h-5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Add location (e.g. Conference Room A, Office)"
                  className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-amber-500"
                />
              </div>

              {/* Online Video Meeting Attachment Toggle */}
              <label className="flex items-center justify-between p-3 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Video className="w-4 h-4 text-amber-600" />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-white">
                      Add Vilo Video Meeting
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Normal events do not generate a video room unless enabled
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={hasVideoMeeting}
                  onChange={(e) => setHasVideoMeeting(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                />
              </label>
            </div>
          )}

          {/* 4. FOCUS TIME AVAILABILITY STATUS */}
          {activeTab === 'focus' && (
            <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200/60 dark:border-purple-900/40 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-900 dark:text-purple-300 flex items-center gap-1.5">
                <Moon className="w-4 h-4 text-purple-600" />
                Focus Block Availability
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Block time for studying, coding, exercise, or rest. Busy blocks prevent others from booking this slot.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAvailabilityStatus('busy')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition text-center ${
                    availabilityStatus === 'busy'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Busy (Blocks Booking)
                </button>
                <button
                  type="button"
                  onClick={() => setAvailabilityStatus('available')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition text-center ${
                    availabilityStatus === 'available'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Available (Free for Booking)
                </button>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Keep details private from other users
                </span>
              </label>
            </div>
          )}

          {/* Add Guests (Only for Meeting or Event) */}
          {(activeTab === 'meeting' || activeTab === 'event') && (
            <div className="flex items-start gap-3">
              <Users className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
              <div className="flex-1">
                <UserSearchSelect
                  selectedUsers={selectedInvitees}
                  onSelectedChange={setSelectedInvitees}
                />
              </div>
            </div>
          )}

          {/* Passcode & Meeting Controls (Only for Meeting) */}
          {activeTab === 'meeting' && (
            <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600" />
                Meeting Security & Control
              </span>
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Optional meeting passcode (e.g. 582910)"
                  className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={waitingRoom}
                    onChange={(e) => setWaitingRoom(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-slate-700 dark:text-slate-300 text-[11px]">Waiting Room</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={participantScreenShare}
                    onChange={(e) => setParticipantScreenShare(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-slate-700 dark:text-slate-300 text-[11px]">Screen Share</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={chatEnabled}
                    onChange={(e) => setChatEnabled(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-slate-700 dark:text-slate-300 text-[11px]">Chat Allowed</span>
                </label>
              </div>
            </div>
          )}

          {/* Color & Visibility */}
          <div className="flex items-start gap-3">
            <Tag className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <div className="flex-1 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                {CALENDAR_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedColor(c.id)}
                    title={c.label}
                    className="w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 relative cursor-pointer"
                    style={{ backgroundColor: c.id }}
                  >
                    {selectedColor === c.id && (
                      <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                    )}
                  </button>
                ))}
              </div>

              {activeTab !== 'focus' && (
                <div className="flex items-center gap-2">
                  <select
                    value={privacy}
                    onChange={(e) => setPrivacy(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-hidden"
                  >
                    <option value="default">Default Visibility</option>
                    <option value="public">Public (Show full details)</option>
                    <option value="busy_only">Busy Only (Hide title & details)</option>
                    <option value="private">Private (Do not share on calendar)</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Reminders & Notifications */}
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <div className="flex-1">
              <ReminderSelector
                reminders={reminders}
                onChange={setReminders}
              />
            </div>
          </div>

          {/* Description */}
          <div className="flex items-start gap-3">
            <AlignLeft className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add description or notes"
              rows={3}
              className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 resize-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="px-6 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-xs transition active:scale-95 flex items-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Saving...
              </>
            ) : (
              'Save'
            )}
          </button>
        </div>

        {/* Conflict Review Modal */}
        <ConflictReviewModal
          isOpen={showConflictModal}
          conflicts={detectedConflicts}
          onClose={() => setShowConflictModal(false)}
          onAdjust={() => setShowConflictModal(false)}
          onProceedWithSkip={() => {
            setShowConflictModal(false);
            handleSubmit(null, true);
          }}
        />
      </div>
    </div>
  );
};

export default CreateEventModal;
