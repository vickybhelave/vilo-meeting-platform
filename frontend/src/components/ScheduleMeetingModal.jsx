import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Calendar,
  Clock,
  Shield,
  Share2,
  MessageSquare,
  Lock,
  Maximize2,
  Repeat,
} from 'lucide-react';
import UserSearchSelect from './UserSearchSelect.jsx';
import { RecurrenceSelector } from './calendar/RecurrenceSelector.jsx';
import { ConflictReviewModal } from './calendar/ConflictReviewModal.jsx';
import ReminderSelector from './ReminderSelector.jsx';

const getTodayLocalDate = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const getNextUpcomingTime = () => {
  const now = new Date();
  const m = now.getMinutes();
  const addMinutes = m < 30 ? (30 - m) : (60 - m);
  const target = new Date(now.getTime() + addMinutes * 60000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(target.getHours())}:${pad(target.getMinutes())}`;
};

export const ScheduleMeetingModal = ({ isOpen, onClose, onSchedule }) => {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => getTodayLocalDate());
  const [time, setTime] = useState(() => getNextUpcomingTime());
  const [duration, setDuration] = useState(45);
  const [passcode, setPasscode] = useState('');
  const [selectedInvitees, setSelectedInvitees] = useState([]);
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [participantScreenShare, setParticipantScreenShare] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [reminders, setReminders] = useState([{ minutesBefore: 10, unit: 'minute', value: 10 }]);
  const [recurrence, setRecurrence] = useState({ pattern: 'none', summary: 'Does not repeat' });
  const [detectedConflicts, setDetectedConflicts] = useState([]);
  const [showConflictModal, setShowConflictModal] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e, skipConflicts = false) => {
    if (e) e.preventDefault();
    if (!title.trim()) return;

    const scheduledDateTime = new Date(`${date}T${time}:00`);
    if (isNaN(scheduledDateTime.getTime())) {
      alert('Invalid meeting date or time.');
      return;
    }
    if (scheduledDateTime.getTime() < Date.now() - 60000) {
      alert('You cannot schedule a meeting in the past. Please select a future date and time.');
      return;
    }

    setLoading(true);
    try {
      const created = await onSchedule({
        title: title.trim(),
        description: description.trim(),
        scheduledDate: scheduledDateTime,
        startTime: scheduledDateTime,
        durationMinutes: Number(duration),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        reminders,
        reminderMinutesBefore: reminders.length > 0 ? reminders[0].minutesBefore : 0,
        sendReminders: reminders.length > 0,
        passcode: passcode.trim(),
        invitees: selectedInvitees,
        recurrence,
        skipConflicts,
        settings: {
          waitingRoom,
          participantScreenShare,
          chatEnabled,
        },
      });

      if (created?.emailDelivery?.failed > 0) {
        const failure = created.emailDelivery.details?.find((d) => d.status === 'failed');
        alert(`Meeting scheduled!\n\nResend Notice: ${failure?.error || 'Email could not be delivered to participants.'}`);
      }

      onClose();
    } catch (err) {
      console.error(err);
      const conflictList =
        err.conflicts ||
        err.response?.data?.conflicts ||
        err.response?.data?.data?.conflicts;

      if (conflictList && conflictList.length > 0) {
        setDetectedConflicts(conflictList);
        setShowConflictModal(true);
      } else {
        alert(typeof err === 'string' ? err : err.response?.data?.message || err.message || 'Failed to schedule meeting');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2 absolute top-5 right-5">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/meetings/schedule');
            }}
            title="Expand to Full Schedule Page"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Schedule Meeting
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set date, time, and invite registered participants
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Title *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Weekly Engineering Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                min={getTodayLocalDate()}
                value={date}
                onChange={(e) => {
                  const todayStr = getTodayLocalDate();
                  if (e.target.value < todayStr) {
                    alert('You cannot schedule a meeting in the past. Please select a future date and time.');
                    setDate(todayStr);
                  } else {
                    setDate(e.target.value);
                    if (e.target.value === todayStr) {
                      const now = new Date();
                      const [h, m] = time.split(':').map(Number);
                      const selTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
                      if (selTime.getTime() <= now.getTime()) {
                        setTime(getNextUpcomingTime());
                      }
                    }
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Time *
              </label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Duration
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>1 hour</option>
                <option value={90}>1.5 hours</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Passcode (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. 529148"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Repeat Dropdown */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-indigo-500 shrink-0" />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Repeat</span>
            </div>
            <RecurrenceSelector
              value={recurrence}
              onChange={setRecurrence}
              startDate={new Date(`${date}T${time}:00`)}
            />
          </div>

          {/* User Search & Select */}
          <UserSearchSelect
            selectedUsers={selectedInvitees}
            onSelectedChange={setSelectedInvitees}
          />

          {/* Control Settings */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Security & Controls
            </span>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <input
                  type="checkbox"
                  checked={waitingRoom}
                  onChange={(e) => setWaitingRoom(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-slate-700 dark:text-slate-300 truncate">Waiting Room</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <input
                  type="checkbox"
                  checked={participantScreenShare}
                  onChange={(e) => setParticipantScreenShare(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-slate-700 dark:text-slate-300 truncate">Screen Share</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <input
                  type="checkbox"
                  checked={chatEnabled}
                  onChange={(e) => setChatEnabled(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-slate-700 dark:text-slate-300 truncate">Chat</span>
              </label>
            </div>
          </div>

          {/* Reminders Selection */}
          <div className="pt-1">
            <ReminderSelector
              reminders={reminders}
              onChange={setReminders}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Agenda / Description (Optional)
            </label>
            <textarea
              rows="2"
              placeholder="What topics will be covered?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !title.trim()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-md shadow-indigo-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {loading ? 'Scheduling...' : 'Confirm Schedule'}
            </button>
          </div>
        </form>
      </div>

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

export default ScheduleMeetingModal;
