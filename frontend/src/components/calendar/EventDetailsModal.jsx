import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Video,
  Clock,
  Calendar,
  Users,
  Lock,
  Edit3,
  Trash2,
  Share2,
  ExternalLink,
  Shield,
  FileText,
  Repeat,
  Target,
  CheckSquare,
  Square,
  MapPin,
  Moon,
  Sparkles,
  Flag,
  Percent,
  Bell,
} from 'lucide-react';
import { formatTimeRange } from '../../utils/calendarLayout.js';
import UserAvatar from '../UserAvatar.jsx';
import { RecurringActionModal } from './RecurringActionModal.jsx';
import { formatReminderLabel } from '../ReminderSelector.jsx';

export const EventDetailsModal = ({
  isOpen,
  onClose,
  meeting,
  currentUser,
  onJoin,
  onEdit,
  onCancel,
  onSave,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  if (!isOpen || !meeting) return null;

  const eventType = meeting.eventType || 'meeting';
  const isBusySlot = meeting.isBusyOnly || meeting.privacy === 'busy_only';
  const meetingCode = meeting.meetingId || meeting.meetingCode;
  const isHost =
    currentUser &&
    (meeting.hostId === currentUser.firebaseUid ||
      meeting.hostId === currentUser._id ||
      meeting.hostId === currentUser.id);

  const isCancelled = meeting.status === 'cancelled';
  const isCompleted = meeting.status === 'completed' || meeting.taskStatus === 'completed' || meeting.goalStatus === 'completed';
  const isOngoing = meeting.status === 'ongoing' || meeting.status === 'active';
  const isRecurring = Boolean(meeting.isRecurring || meeting.seriesId);

  // Online meeting condition: only true meetings or events with hasVideoMeeting
  const isOnlineMeeting =
    !isBusySlot &&
    (eventType === 'meeting' || (eventType === 'event' && meeting.hasVideoMeeting) || eventType === 'booking') &&
    Boolean(meeting.meetingUrl || meeting.meetingId);

  const meetingUrl = meetingCode && isOnlineMeeting ? `${window.location.origin}/meet/${meetingCode}` : '';

  const timeRange = formatTimeRange(
    meeting.scheduledDate || meeting.startTime,
    meeting.durationMinutes || 60
  );

  const meetingDate = new Date(meeting.scheduledDate || meeting.startTime);
  const formattedDate = !isNaN(meetingDate.getTime())
    ? meetingDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  const handleCopyLink = () => {
    if (!meetingUrl) return;
    navigator.clipboard.writeText(meetingUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    if (!meetingCode) return;
    navigator.clipboard.writeText(meetingCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Direct toggle task completion
  const handleToggleTask = async () => {
    if (!onSave || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    try {
      const newStatus = meeting.taskStatus === 'completed' ? 'pending' : 'completed';
      await onSave(meeting._id || meeting.meetingId, {
        taskStatus: newStatus,
        scope: 'this',
      });
      meeting.taskStatus = newStatus;
    } catch (err) {
      console.error('Failed to toggle task status:', err);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Direct update goal progress
  const handleQuickGoalUpdate = async (newProgress) => {
    if (!onSave || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    try {
      const newStatus = newProgress >= 100 ? 'completed' : newProgress > 0 ? 'in_progress' : 'not_started';
      await onSave(meeting._id || meeting.meetingId, {
        progress: newProgress,
        goalStatus: newStatus,
        scope: 'this',
      });
      meeting.progress = newProgress;
      meeting.goalStatus = newStatus;
    } catch (err) {
      console.error('Failed to update goal progress:', err);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top colored strip */}
        <div
          className="h-4 w-full"
          style={{ backgroundColor: meeting.color || '#3b82f6' }}
        />

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {/* Header row: Status badges & action icons */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Event Type Badge */}
              {eventType === 'goal' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                  <Target className="w-3 h-3" />
                  Goal
                </span>
              )}
              {eventType === 'task' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800">
                  <CheckSquare className="w-3 h-3" />
                  Task
                </span>
              )}
              {eventType === 'event' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <Calendar className="w-3 h-3" />
                  Event
                </span>
              )}
              {eventType === 'focus' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                  <Moon className="w-3 h-3" />
                  Focus Time
                </span>
              )}
              {eventType === 'meeting' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                  <Video className="w-3 h-3" />
                  Meeting
                </span>
              )}

              {/* Status Badges */}
              {isOngoing && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Live Now
                </span>
              )}
              {isCancelled && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300">
                  Cancelled
                </span>
              )}
              {isCompleted && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  Completed
                </span>
              )}
              {isRecurring && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 border border-purple-200/60">
                  <Repeat className="w-3 h-3" />
                  Recurring
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 text-slate-500">
              {isHost && !isCancelled && onEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(meeting);
                  }}
                  title="Edit"
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              )}
              {isHost && !isCancelled && onCancel && (
                <button
                  type="button"
                  onClick={() => {
                    if (isRecurring) {
                      setShowCancelModal(true);
                    } else if (window.confirm('Are you sure you want to delete/cancel this item?')) {
                      onCancel(meeting._id || meeting.id || meeting.meetingId);
                      onClose();
                    }
                  }}
                  title="Delete"
                  className="p-1.5 rounded-full hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-500 hover:text-rose-700 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Title (with Strike-through for completed tasks) */}
          <div>
            <h2
              className={`text-xl sm:text-2xl font-bold text-slate-900 dark:text-white ${
                meeting.taskStatus === 'completed' ? 'line-through text-slate-400 dark:text-slate-500' : ''
              }`}
            >
              {isBusySlot ? 'Busy Slot' : meeting.title || 'Untitled'}
            </h2>
            {isBusySlot && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                Details are private according to calendar sharing preferences.
              </p>
            )}
          </div>

          {/* Recurrence summary banner if recurring */}
          {isRecurring && !isBusySlot && (
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-900/50 text-xs font-semibold text-purple-900 dark:text-purple-200">
              <Repeat className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
              <div className="flex-1">
                <span>{meeting.recurrenceRule?.summary || 'Recurring series'}</span>
                {meeting.occurrenceIndex !== undefined && meeting.totalOccurrences ? (
                  <span className="text-purple-600 dark:text-purple-400 font-normal ml-2">
                    (Occurrence {meeting.occurrenceIndex + 1} of {meeting.totalOccurrences})
                  </span>
                ) : null}
              </div>
            </div>
          )}

          {/* Date & Time info */}
          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
            <Clock className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                {timeRange}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {formattedDate} • {meeting.durationMinutes || 60} minutes
              </p>
            </div>
          </div>

          {/* Configured Reminders */}
          {!isBusySlot && (
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <Bell className="w-5 h-5 text-indigo-500 mt-0.5 shrink-0" />
              <div className="text-sm">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  Reminders
                </p>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {Array.isArray(meeting.reminders) && meeting.reminders.length > 0 ? (
                    meeting.reminders.map((r, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60"
                      >
                        <Clock className="w-3 h-3" />
                        {formatReminderLabel(r)}
                      </span>
                    ))
                  ) : meeting.reminderMinutesBefore !== undefined && meeting.sendReminders !== false ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60">
                      <Clock className="w-3 h-3" />
                      {meeting.reminderMinutesBefore === 0
                        ? 'At start time'
                        : `${meeting.reminderMinutesBefore} minutes before`}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-slate-500 italic">
                      No reminders configured
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TYPE-SPECIFIC HIGHLIGHT CARDS */}

          {/* TASK COMPLETION CHECKBOX & PRIORITY */}
          {eventType === 'task' && !isBusySlot && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleTask}
                  disabled={isUpdatingStatus}
                  className="w-6 h-6 rounded-lg border-2 border-indigo-600 flex items-center justify-center bg-white dark:bg-slate-800 hover:scale-105 transition cursor-pointer"
                >
                  {meeting.taskStatus === 'completed' && (
                    <Check className="w-4 h-4 text-indigo-600 stroke-[3]" />
                  )}
                </button>
                <div>
                  <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    {meeting.taskStatus === 'completed' ? 'Task Completed' : 'Task Pending'}
                  </p>
                  <p className="text-[11px] text-indigo-600 dark:text-indigo-400">
                    Priority: <span className="capitalize font-semibold">{meeting.priority || 'Medium'}</span>
                  </p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                meeting.priority === 'high'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                  : meeting.priority === 'low'
                  ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
              }`}>
                {meeting.priority || 'Medium'}
              </span>
            </div>
          )}

          {/* GOAL PROGRESS & STATUS */}
          {eventType === 'goal' && !isBusySlot && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-emerald-600" />
                  Goal Progress: {meeting.progress || 0}%
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {(meeting.goalStatus || 'not_started').replace('_', ' ')}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-emerald-500 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, meeting.progress || 0))}%` }}
                />
              </div>

              {/* Quick Progress Buttons */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-medium">Quick update:</span>
                {[25, 50, 75, 100].map((pVal) => (
                  <button
                    key={pVal}
                    type="button"
                    onClick={() => handleQuickGoalUpdate(pVal)}
                    disabled={isUpdatingStatus}
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 transition cursor-pointer"
                  >
                    {pVal}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* EVENT LOCATION */}
          {eventType === 'event' && meeting.location && !isBusySlot && (
            <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Location: {meeting.location}</span>
            </div>
          )}

          {/* FOCUS TIME / BUSY AVAILABILITY */}
          {eventType === 'focus' && !isBusySlot && (
            <div className="flex items-center justify-between p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-900/50 text-xs">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-purple-600" />
                <span className="font-bold text-purple-900 dark:text-purple-200">
                  Focus Block: {meeting.availabilityStatus === 'available' ? 'Available' : 'Busy'}
                </span>
              </div>
              <span className="text-[10px] text-purple-700 dark:text-purple-300 font-medium">
                {meeting.availabilityStatus === 'available' ? 'Free for booking' : 'Blocks bookings'}
              </span>
            </div>
          )}

          {!isBusySlot && (
            <>
              {/* Meeting Code & Quick Copy - ONLY SHOWN FOR VALID ONLINE MEETINGS */}
              {isOnlineMeeting && meetingCode && (
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Online Meeting Room
                    </span>
                    <p className="text-lg font-mono font-bold text-slate-900 dark:text-white tracking-wider">
                      {meetingCode}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-200 flex items-center gap-1 shadow-2xs transition cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1 shadow-2xs transition cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                      {copiedLink ? 'Link Copied' : 'Share Link'}
                    </button>
                  </div>
                </div>
              )}

              {/* Host information */}
              {meeting.hostName && (
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={meeting.hostName}
                    avatar={meeting.hostAvatar}
                    size="md"
                  />
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                      Organizer
                    </span>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                      {meeting.hostName}
                    </p>
                  </div>
                </div>
              )}

              {/* Participants */}
              {meeting.participants && meeting.participants.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <Users className="w-3.5 h-3.5" />
                    <span>Guests ({meeting.participants.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1">
                    {meeting.participants.map((p, idx) => {
                      const pEmail = typeof p === 'string' ? p : p.email || p.name;
                      const pName = typeof p === 'string' ? p.split('@')[0] : p.name || p.email;
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <span className="w-2 h-2 rounded-full bg-blue-500" />
                          <span className="truncate max-w-[140px]">{pName}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Description */}
              {meeting.description && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Description / Notes</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl whitespace-pre-wrap leading-relaxed">
                    {meeting.description}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action: Join button ONLY FOR VALID ONLINE MEETINGS */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            Close
          </button>

          {isOnlineMeeting && !isCancelled && (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onJoin) onJoin(meeting);
                else window.location.href = `/meet/${meetingCode}`;
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-md shadow-blue-500/20 transition cursor-pointer"
            >
              <Video className="w-4 h-4" />
              Join Meeting
            </button>
          )}
        </div>

        {/* Recurring Cancel Scope Modal */}
        <RecurringActionModal
          isOpen={showCancelModal}
          onClose={() => setShowCancelModal(false)}
          actionType="cancel"
          meetingTitle={meeting.title}
          onConfirm={(scope) => {
            setShowCancelModal(false);
            onCancel(meeting._id || meeting.id || meeting.meetingId, { scope });
            onClose();
          }}
        />
      </div>
    </div>
  );
};

export default EventDetailsModal;
