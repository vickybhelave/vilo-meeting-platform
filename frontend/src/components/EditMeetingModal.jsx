import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  Lock,
  Shield,
  Share2,
  MessageSquare,
  Edit3,
  Repeat,
  Target,
  CheckSquare,
  MapPin,
  Moon,
  Flag,
  Video,
  Bell,
} from 'lucide-react';
import ReminderSelector from './ReminderSelector.jsx';

export const EditMeetingModal = ({ isOpen, onClose, meeting, onSave }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(45);
  const [passcode, setPasscode] = useState('');
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [participantScreenShare, setParticipantScreenShare] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);

  // Type-specific state
  const [goalStatus, setGoalStatus] = useState('not_started');
  const [progress, setProgress] = useState(0);
  const [taskStatus, setTaskStatus] = useState('pending');
  const [priority, setPriority] = useState('medium');
  const [location, setLocation] = useState('');
  const [hasVideoMeeting, setHasVideoMeeting] = useState(false);
  const [availabilityStatus, setAvailabilityStatus] = useState('busy');

  const [loading, setLoading] = useState(false);
  const [editScope, setEditScope] = useState('this'); // 'this' | 'following' | 'all'
  const [reminders, setReminders] = useState([{ minutesBefore: 10, unit: 'minute', value: 10 }]);

  const eventType = meeting?.eventType || 'meeting';
  const isRecurring = Boolean(meeting?.isRecurring || meeting?.seriesId);

  useEffect(() => {
    if (meeting) {
      setTitle(meeting.title || '');
      setDescription(meeting.description || '');
      const d = new Date(meeting.scheduledDate || meeting.startTime || Date.now());
      setDate(d.toISOString().split('T')[0]);
      setTime(d.toTimeString().slice(0, 5));
      setDuration(meeting.durationMinutes || 45);
      setPasscode(meeting.passcode || '');
      setWaitingRoom(Boolean(meeting.settings?.waitingRoom));
      setParticipantScreenShare(meeting.settings?.participantScreenShare !== false);
      setChatEnabled(meeting.settings?.chatEnabled !== false);

      // Type-specific
      setGoalStatus(meeting.goalStatus || 'not_started');
      setProgress(meeting.progress || 0);
      setTaskStatus(meeting.taskStatus || 'pending');
      setPriority(meeting.priority || 'medium');
      setLocation(meeting.location || '');
      setHasVideoMeeting(Boolean(meeting.hasVideoMeeting));
      setAvailabilityStatus(meeting.availabilityStatus || 'busy');

      if (Array.isArray(meeting.reminders) && meeting.reminders.length > 0) {
        setReminders(meeting.reminders);
      } else if (meeting.reminderMinutesBefore !== undefined && meeting.sendReminders !== false) {
        setReminders([
          {
            minutesBefore: Number(meeting.reminderMinutesBefore),
            unit: 'minute',
            value: Number(meeting.reminderMinutesBefore),
          },
        ]);
      } else if (meeting.sendReminders === false) {
        setReminders([]);
      } else {
        setReminders([{ minutesBefore: 10, unit: 'minute', value: 10 }]);
      }

      setEditScope('this');
    }
  }, [meeting]);

  if (!isOpen || !meeting) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const scheduledDateTime = new Date(`${date}T${time}:00`);
    if (isNaN(scheduledDateTime.getTime())) {
      alert('Invalid date or time.');
      return;
    }
    if (scheduledDateTime.getTime() < Date.now() - 60000) {
      alert('You cannot schedule an item in the past. Please select a future date and time.');
      return;
    }

    setLoading(true);
    try {
      await onSave(meeting.meetingId || meeting._id, {
        title: title.trim(),
        description: description.trim(),
        scheduledDate: scheduledDateTime,
        startTime: scheduledDateTime,
        durationMinutes: Number(duration),
        passcode: eventType === 'meeting' ? passcode.trim() : '',
        reminders,
        reminderMinutesBefore: reminders.length > 0 ? reminders[0].minutesBefore : 0,
        sendReminders: reminders.length > 0,
        scope: isRecurring ? editScope : 'this',
        // Type fields
        eventType,
        goalStatus: eventType === 'goal' ? goalStatus : undefined,
        progress: eventType === 'goal' ? Number(progress) : undefined,
        taskStatus: eventType === 'task' ? taskStatus : undefined,
        priority: eventType === 'task' ? priority : undefined,
        location: eventType === 'event' ? location.trim() : undefined,
        hasVideoMeeting: eventType === 'event' ? hasVideoMeeting : eventType === 'meeting',
        availabilityStatus: eventType === 'focus' ? availabilityStatus : undefined,
        settings: {
          waitingRoom,
          participantScreenShare,
          chatEnabled,
        },
      });

      onClose();
    } catch (err) {
      console.error(err);
      alert(typeof err === 'string' ? err : 'Failed to update');
    } finally {
      setLoading(false);
    }
  };

  const getHeaderIcon = () => {
    switch (eventType) {
      case 'goal': return <Target className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />;
      case 'task': return <CheckSquare className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />;
      case 'event': return <Calendar className="w-6 h-6 text-amber-600 dark:text-amber-400" />;
      case 'focus': return <Moon className="w-6 h-6 text-purple-600 dark:text-purple-400" />;
      default: return <Edit3 className="w-6 h-6 text-blue-600 dark:text-blue-400" />;
    }
  };

  const getHeaderTitle = () => {
    switch (eventType) {
      case 'goal': return 'Edit Goal';
      case 'task': return 'Edit Task';
      case 'event': return 'Edit Event';
      case 'focus': return 'Edit Focus Time';
      default: return 'Edit Meeting Settings';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
            {getHeaderIcon()}
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white capitalize">
              {getHeaderTitle()}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update schedule, details, and properties
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Recurring Scope Selection */}
          {isRecurring && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-900/50 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-300">
                <Repeat className="w-3.5 h-3.5" />
                <span>Recurring Event: Apply changes to:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${editScope === 'this' ? 'bg-white dark:bg-slate-800 border-indigo-500 text-indigo-600 dark:text-indigo-400 shadow-2xs' : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/50'}`}>
                  <input type="radio" name="editScope" checked={editScope === 'this'} onChange={() => setEditScope('this')} className="text-indigo-600" />
                  <span>This event</span>
                </label>
                <label className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${editScope === 'following' ? 'bg-white dark:bg-slate-800 border-indigo-500 text-indigo-600 dark:text-indigo-400 shadow-2xs' : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/50'}`}>
                  <input type="radio" name="editScope" checked={editScope === 'following'} onChange={() => setEditScope('following')} className="text-indigo-600" />
                  <span>Following</span>
                </label>
                <label className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${editScope === 'all' ? 'bg-white dark:bg-slate-800 border-indigo-500 text-indigo-600 dark:text-indigo-400 shadow-2xs' : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/50'}`}>
                  <input type="radio" name="editScope" checked={editScope === 'all'} onChange={() => setEditScope('all')} className="text-indigo-600" />
                  <span>All events</span>
                </label>
              </div>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Description / Notes
            </label>
            <textarea
              rows="2"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
            />
          </div>

          {/* Date & Start Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                min={new Date().toISOString().split('T')[0]}
                value={date}
                onChange={(e) => {
                  const todayStr = new Date().toISOString().split('T')[0];
                  if (e.target.value < todayStr) {
                    alert('You cannot schedule an item in the past. Please select a future date and time.');
                    setDate(todayStr);
                  } else {
                    setDate(e.target.value);
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Start Time *
              </label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Duration */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Duration
            </label>
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
              <option value={60}>1 hour</option>
              <option value={90}>1.5 hours</option>
              <option value={120}>2 hours</option>
            </select>
          </div>

          {/* TYPE-SPECIFIC EDIT SECTIONS */}

          {/* GOAL EDIT */}
          {eventType === 'goal' && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span>Progress: {progress}%</span>
                <span className="capitalize">Status: {goalStatus.replace('_', ' ')}</span>
              </div>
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
              <div className="grid grid-cols-3 gap-2">
                {['not_started', 'in_progress', 'completed'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setGoalStatus(st);
                      if (st === 'completed') setProgress(100);
                      else if (st === 'not_started') setProgress(0);
                    }}
                    className={`py-1 rounded-lg text-xs font-semibold border ${
                      goalStatus === st
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TASK EDIT */}
          {eventType === 'task' && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={taskStatus === 'completed'}
                  onChange={(e) => setTaskStatus(e.target.checked ? 'completed' : 'pending')}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                  Mark Task Completed
                </span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Priority
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['low', 'medium', 'high'].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                        priority === p
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* EVENT LOCATION & ONLINE VIDEO TOGGLE */}
          {eventType === 'event' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Location
                </label>
                <input
                  type="text"
                  placeholder="e.g. Conference Room 2"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                />
              </div>
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <div className="flex items-center gap-2 text-xs">
                  <Video className="w-4 h-4 text-amber-500" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Add Vilo Video Meeting
                  </span>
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

          {/* FOCUS TIME AVAILABILITY */}
          {eventType === 'focus' && (
            <div className="p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 space-y-2">
              <span className="text-xs font-bold text-purple-900 dark:text-purple-200 block">
                Availability Status
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAvailabilityStatus('busy')}
                  className={`py-1.5 rounded-xl text-xs font-bold border ${
                    availabilityStatus === 'busy'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Busy
                </button>
                <button
                  type="button"
                  onClick={() => setAvailabilityStatus('available')}
                  className={`py-1.5 rounded-xl text-xs font-bold border ${
                    availabilityStatus === 'available'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Available
                </button>
              </div>
            </div>
          )}

          {/* MEETING CONTROLS (Only for Meeting) */}
          {eventType === 'meeting' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Meeting Passcode (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 123456"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Meeting Controls
                </span>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <Shield className="w-4 h-4 text-blue-500" />
                    <div>
                      <p className="font-semibold">Waiting Room</p>
                      <p className="text-[11px] text-slate-400">Admit participants before they join</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={waitingRoom}
                    onChange={(e) => setWaitingRoom(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <Share2 className="w-4 h-4 text-blue-500" />
                    <div>
                      <p className="font-semibold">Participant Screen Sharing</p>
                      <p className="text-[11px] text-slate-400">Allow attendees to share screens</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={participantScreenShare}
                    onChange={(e) => setParticipantScreenShare(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <MessageSquare className="w-4 h-4 text-blue-500" />
                    <div>
                      <p className="font-semibold">Meeting Chat</p>
                      <p className="text-[11px] text-slate-400">Allow in-meeting messaging</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={chatEnabled}
                    onChange={(e) => setChatEnabled(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
                  />
                </label>
              </div>

              {/* Reminders Configuration */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <ReminderSelector
                  reminders={reminders}
                  onChange={setReminders}
                />
              </div>
            </>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !title.trim()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-md shadow-blue-500/20 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditMeetingModal;
