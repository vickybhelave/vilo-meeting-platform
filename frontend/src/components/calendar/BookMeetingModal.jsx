import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  User,
  CheckCircle2,
  AlertCircle,
  Lock,
  ChevronRight,
  Shield,
  Send,
  Repeat,
} from 'lucide-react';
import { calendarService } from '../../services/calendarService.js';
import UserAvatar from '../UserAvatar.jsx';
import { RecurrenceSelector } from './RecurrenceSelector.jsx';
import { ConflictReviewModal } from './ConflictReviewModal.jsx';

export const BookMeetingModal = ({
  isOpen,
  onClose,
  targetPerson,
  initialDate,
  onBookingSuccess,
}) => {
  const todayStr = React.useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    const currentTodayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const d = initialDate || now;
    const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return dStr < currentTodayStr ? currentTodayStr : dStr;
  });

  const [duration, setDuration] = useState(30);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [availabilityData, setAvailabilityData] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [recurrence, setRecurrence] = useState({ pattern: 'none', summary: 'Does not repeat' });
  const [detectedConflicts, setDetectedConflicts] = useState([]);
  const [showConflictModal, setShowConflictModal] = useState(false);

  // Fetch slots whenever selectedDate, duration, or targetPerson changes
  useEffect(() => {
    if (!isOpen || !targetPerson) return;

    let isMounted = true;
    const fetchSlots = async () => {
      setLoadingSlots(true);
      setError('');
      setSelectedSlot(null);
      setDetectedConflicts([]);
      setShowConflictModal(false);
      try {
        const targetId = targetPerson._id || targetPerson.id || targetPerson.firebaseUid;
        const data = await calendarService.getUserAvailability(
          targetId,
          selectedDate,
          Number(duration)
        );
        if (isMounted) {
          setAvailabilityData(data);
        }
      } catch (err) {
        if (isMounted) {
          console.error(err);
          setError(typeof err === 'string' ? err : err.message || 'Failed to load availability');
        }
      } finally {
        if (isMounted) setLoadingSlots(false);
      }
    };

    fetchSlots();
    return () => {
      isMounted = false;
    };
  }, [isOpen, targetPerson, selectedDate, duration]);

  if (!isOpen || !targetPerson) return null;

  const handleBook = async (e, skipConflicts = false) => {
    if (e) e.preventDefault();
    if (!selectedSlot) {
      setError('Please select an available time slot.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a meeting topic.');
      return;
    }

    // Revalidate that selected slot start time is in the future
    let slotStartTime;
    if (selectedSlot.start && String(selectedSlot.start).includes('T')) {
      slotStartTime = new Date(selectedSlot.start);
    } else {
      slotStartTime = new Date(`${selectedDate}T${selectedSlot.start || selectedSlot.time}:00`);
    }

    const now = Date.now();
    if (slotStartTime.getTime() < now - 60000) {
      setError('You cannot schedule a meeting in the past. Please select a future date and time.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const targetId = targetPerson._id || targetPerson.id || targetPerson.firebaseUid;
      const result = await calendarService.bookCalendarSlot(targetId, {
        title: title.trim(),
        description: description.trim(),
        date: selectedDate,
        startTime: selectedSlot.start,
        durationMinutes: Number(duration),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        recurrence,
        skipConflicts,
      });

      if (onBookingSuccess) {
        onBookingSuccess(result.meeting || result);
      }
      onClose();
    } catch (err) {
      console.error('Book calendar slot error:', err);
      const conflictList =
        err.conflicts ||
        err.response?.data?.conflicts ||
        err.response?.data?.data?.conflicts;

      if (conflictList && conflictList.length > 0) {
        setDetectedConflicts(conflictList);
        setShowConflictModal(true);
      } else {
        setError(
          typeof err === 'string'
            ? err
            : err.response?.data?.message || err.message || 'Failed to book slot. It may have already been booked.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formatSlotTime = (slot) => {
    if (slot?.time && !slot.time.includes('T') && !slot.time.includes('Z') && !slot.time.includes('-')) return slot.time;
    const raw = slot?.start || slot?.time;
    if (!raw) return '';
    try {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
      return String(raw);
    } catch {
      return String(raw);
    }
  };

  const nowMs = Date.now();
  const slots = (availabilityData?.slots || []).filter((s) => {
    let slotStartTime;
    if (s.start && String(s.start).includes('T')) {
      slotStartTime = new Date(s.start).getTime();
    } else {
      slotStartTime = new Date(`${selectedDate}T${s.time || s.start}:00`).getTime();
    }
    return slotStartTime > nowMs - 60000;
  });
  const availableSlots = slots.filter((s) => s.available);
  const busySlots = slots.filter((s) => !s.available);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/30">
          <div className="flex items-center gap-3.5">
            <UserAvatar
              name={targetPerson.name || targetPerson.displayName || targetPerson.email}
              avatar={targetPerson.avatar || targetPerson.photoURL}
              size="lg"
            />
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Book Meeting With
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {targetPerson.name || targetPerson.displayName || 'Vilo Member'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {targetPerson.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-200/60 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Meeting title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Meeting Topic *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Project Sync / Portfolio Review"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500"
            />
          </div>

          {/* Date & Duration Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Date
              </label>
              <input
                type="date"
                value={selectedDate}
                min={todayStr}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val < todayStr) {
                    setError('You cannot schedule a meeting in the past. Please select a future date and time.');
                    setSelectedDate(todayStr);
                  } else {
                    setSelectedDate(val);
                    setError('');
                  }
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Duration
              </label>
              <div className="flex items-center gap-2">
                {[15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDuration(m)}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition ${
                      duration === m
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Repeat Dropdown */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Repeat booking</span>
            </div>
            <RecurrenceSelector
              value={recurrence}
              onChange={setRecurrence}
              startDate={new Date(selectedDate)}
            />
          </div>

          {/* Time Slots */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Select Time Slot
              </label>
              <div className="flex items-center gap-2">
                {selectedSlot && (
                  <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-900">
                    Selected: {formatSlotTime(selectedSlot)}
                  </span>
                )}
                <span className="text-xs text-slate-400">
                  {availableSlots.length} available
                </span>
              </div>
            </div>

            {loadingSlots ? (
              <div className="py-8 flex flex-col items-center justify-center text-slate-400">
                <div className="w-6 h-6 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin mb-2" />
                <span className="text-xs">Checking real-time calendar availability...</span>
              </div>
            ) : slots.length === 0 ? (
              <div className="py-6 text-center text-slate-500 text-xs">
                {selectedDate === todayStr
                  ? 'No more available slots remaining for today. Please select tomorrow or another date.'
                  : 'No slots configured for this day.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 min-[440px]:grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1">
                {slots.map((slot, idx) => {
                  const isSelected =
                    selectedSlot?.start === slot.start && selectedSlot?.end === slot.end;
                  const slotLabel = formatSlotTime(slot);

                  if (!slot.available) {
                    return (
                      <div
                        key={idx}
                        title="Slot busy or outside working hours"
                        className="p-2 text-center text-xs font-medium rounded-xl bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-600 border border-slate-200/50 dark:border-slate-800 line-through cursor-not-allowed select-none"
                      >
                        {slotLabel}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedSlot(slot)}
                      className={`p-2 text-center text-xs font-bold rounded-xl border transition active:scale-95 ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20'
                      }`}
                    >
                      {slotLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Message / Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Add Note / Agenda (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What would you like to discuss?"
              rows={2}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleBook}
            disabled={submitting || !selectedSlot}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 active:scale-95 shadow-md shadow-blue-500/20 transition"
          >
            {submitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Confirming...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Confirm Booking
              </>
            )}
          </button>
        </div>
      </div>

      {showConflictModal && (
        <ConflictReviewModal
          isOpen={showConflictModal}
          onClose={() => setShowConflictModal(false)}
          conflicts={detectedConflicts}
          onSkipConflicts={() => {
            setShowConflictModal(false);
            handleBook(null, true);
          }}
          onAdjustSchedule={() => {
            setShowConflictModal(false);
          }}
        />
      )}
    </div>
  );
};

export default BookMeetingModal;
