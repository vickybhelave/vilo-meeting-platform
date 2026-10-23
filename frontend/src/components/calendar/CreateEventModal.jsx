import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import UserSearchSelect from '../UserSearchSelect.jsx';

const CALENDAR_COLORS = [
  { id: '#039be5', label: 'Peacock (Blue)' },
  { id: '#7986cb', label: 'Lavender' },
  { id: '#33b679', label: 'Sage (Green)' },
  { id: '#8e24aa', label: 'Grape (Purple)' },
  { id: '#e67c73', label: 'Flamingo' },
  { id: '#f6bf26', label: 'Banana (Yellow)' },
  { id: '#f4511e', label: 'Tangerine' },
  { id: '#616161', label: 'Graphite' },
];

export const CreateEventModal = ({
  isOpen,
  onClose,
  initialDate,
  initialHour = 9,
  initialMinutes = 0,
  onSchedule,
}) => {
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
  const [privacy, setPrivacy] = useState('default');
  const [passcode, setPasscode] = useState('');
  const [recurrence, setRecurrence] = useState('none');
  const [selectedInvitees, setSelectedInvitees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const todayStr = React.useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  // Update initial time/date if prop changes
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
      setError('');
    }
  }, [isOpen, initialDate, initialHour, initialMinutes]);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a meeting title');
      return;
    }

    // Revalidate past date and past time on submission
    const scheduledDateTime = new Date(`${date}T${startTime}:00`);
    const now = Date.now();
    if (isNaN(scheduledDateTime.getTime())) {
      setError('Invalid meeting date or time.');
      return;
    }
    if (scheduledDateTime.getTime() < now - 60000) {
      setError('You cannot schedule a meeting in the past. Please select a future date and time.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        scheduledDate: scheduledDateTime,
        startTime: scheduledDateTime,
        durationMinutes: Number(duration),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        sendReminders: true,
        passcode: passcode.trim(),
        color: selectedColor,
        privacy,
        recurrence,
        invitees: selectedInvitees,
        settings: {
          waitingRoom: false,
          participantScreenShare: true,
          chatEnabled: true,
        },
      };

      const created = await onSchedule(payload);
      if (created?.emailDelivery?.failed > 0) {
        const failure = created.emailDelivery.details?.find((d) => d.status === 'failed');
        alert(`Meeting scheduled!\n\nEmail notice: ${failure?.error || 'Some emails could not be delivered.'}`);
      }
      onClose();
    } catch (err) {
      console.error(err);
      setError(typeof err === 'string' ? err : err.message || 'Failed to schedule meeting');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Header Bar */}
        <div
          className="h-3 w-full transition-colors"
          style={{ backgroundColor: selectedColor }}
        />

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
                placeholder="Add title"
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
                      setError('You cannot schedule a meeting in the past. Please select a future date and time.');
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
                      setError('You cannot schedule a meeting in the past. Please select a future date and time.');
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
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg transition ${
                      Number(duration) === mins
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {mins < 60 ? `${mins}m` : mins === 60 ? '1 hr' : `${mins / 60} hrs`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Add Guests (UserSearchSelect) */}
          <div className="flex items-start gap-3">
            <Users className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <div className="flex-1">
              <UserSearchSelect
                selectedUsers={selectedInvitees}
                onSelectedChange={setSelectedInvitees}
              />
            </div>
          </div>

          {/* Color & Visibility */}
          <div className="flex items-start gap-3">
            <Tag className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <div className="flex-1 space-y-3">
              {/* Color picker circles */}
              <div className="flex items-center gap-2 flex-wrap">
                {CALENDAR_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedColor(c.id)}
                    title={c.label}
                    className="w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 relative"
                    style={{ backgroundColor: c.id }}
                  >
                    {selectedColor === c.id && (
                      <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                    )}
                  </button>
                ))}
              </div>

              {/* Privacy selector */}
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

                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-hidden"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
          </div>

          {/* Passcode (Optional) */}
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Optional meeting passcode"
              className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
            />
          </div>

          {/* Description */}
          <div className="flex items-start gap-3">
            <AlignLeft className="w-5 h-5 text-slate-400 mt-2 shrink-0" />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add description or agenda"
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
            className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="px-6 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-xs transition active:scale-95 flex items-center gap-2"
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
      </div>
    </div>
  );
};

export default CreateEventModal;
