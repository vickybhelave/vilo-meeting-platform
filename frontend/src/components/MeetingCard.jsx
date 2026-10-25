import React, { useState } from 'react';
import {
  Video,
  Calendar,
  Clock,
  Copy,
  Check,
  Users,
  ExternalLink,
  Edit3,
  Trash2,
  Info,
  Lock,
} from 'lucide-react';
import { formatDate, formatTime } from '../utils/dateFormatter.js';

export const MeetingCard = ({
  meeting,
  currentUser,
  isRecent = false,
  isToday = false,
  onJoin,
  onDetails,
  onEdit,
  onCancel,
}) => {
  const [copied, setCopied] = useState(false);

  const isHost = meeting.hostId === currentUser?.firebaseUid;
  const isCancelled = meeting.status === 'cancelled';
  const isCompleted = isRecent || meeting.status === 'completed';
  const isMissed = Boolean(meeting.isMissed);

  const handleCopyCode = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(meeting.meetingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyLink = (e) => {
    e.stopPropagation();
    const url = `${window.location.origin}/meet/${meeting.meetingId || meeting.meetingCode}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 transition-all duration-200 flex flex-col justify-between group shadow-sm hover:shadow-lg hover:shadow-indigo-500/5 ${
        isMissed
          ? 'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/15 dark:bg-rose-950/10'
          : isToday && !isCancelled && !isCompleted
          ? 'border-indigo-500/60 dark:border-indigo-500/40 ring-1 ring-indigo-500/20'
          : isCancelled
          ? 'border-rose-200 dark:border-rose-950 opacity-70'
          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600'
      }`}
    >
      <div>
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                isMissed
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-500'
                  : isCancelled
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-500'
                  : isToday && !isCompleted
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : isCompleted
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  : 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-colors'
              }`}
            >
              <Video className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <h4 className="font-semibold text-slate-900 dark:text-white text-base truncate">
                {meeting.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Host: <span className="font-medium text-slate-700 dark:text-slate-300">{meeting.hostName || meeting.host?.name}</span>
                {isHost && (
                  <span className="ml-1 text-[10px] bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-bold px-1.5 py-0.2 rounded">
                    (You)
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Status Indicator */}
          <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold">
            <span
              className={`w-2 h-2 rounded-full ${
                isMissed
                  ? 'bg-rose-500'
                  : isCancelled
                  ? 'bg-rose-500'
                  : isToday && !isCompleted
                  ? 'bg-indigo-600 animate-pulse'
                  : isCompleted
                  ? 'bg-slate-400'
                  : 'bg-emerald-500'
              }`}
            />
            <span
              className={
                isMissed
                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                  : isCancelled
                  ? 'text-rose-600 dark:text-rose-400'
                  : isToday && !isCompleted
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : isCompleted
                  ? 'text-slate-500'
                  : 'text-emerald-600 dark:text-emerald-400'
              }
            >
              {isMissed ? 'Missed' : isCancelled ? 'Cancelled' : isToday && !isCompleted ? 'Today' : isCompleted ? 'Completed' : 'Upcoming'}
            </span>
          </div>
        </div>

        {meeting.description && (
          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-3">
            {meeting.description}
          </p>
        )}

        {/* Date, Time, Duration Info */}
        <div className="space-y-1.5 py-2.5 border-y border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{formatDate(meeting.scheduledDate || meeting.startTime)}</span>
            </div>
            {meeting.passcode && (
              <span className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-mono">
                <Lock className="w-3 h-3" /> Passcode
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {formatTime(meeting.startTime || meeting.scheduledDate)} (
              {meeting.durationMinutes || 45} mins)
            </span>
          </div>

          {meeting.participants && meeting.participants.length > 0 && (
            <div className="flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {meeting.participants.length} attendee{meeting.participants.length > 1 ? 's' : ''}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions: Meeting Code + Buttons */}
      <div className="mt-4 pt-1 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <code className="text-xs font-mono bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md text-slate-700 dark:text-slate-300">
              {meeting.meetingCode}
            </code>
            <button
              onClick={handleCopyCode}
              title="Copy Meeting Code"
              className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Edit & Cancel Buttons where allowed (Only Host) */}
          {isHost && !isCancelled && !isCompleted && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onEdit?.(meeting)}
                title="Edit Meeting Settings"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Cancel this scheduled meeting?')) {
                    onCancel?.(meeting.meetingId || meeting._id);
                  }
                }}
                title="Cancel Meeting"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Primary Action Buttons: Details and Join */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDetails?.(meeting)}
            className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-slate-400" />
            <span>Details</span>
          </button>

          {!isCancelled && (
            <button
              type="button"
              onClick={() => onJoin?.(meeting.meetingId || meeting.meetingCode)}
              className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                isCompleted
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:shadow-indigo-500/20'
              }`}
            >
              <span>{isCompleted ? 'Re-open' : 'Join'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MeetingCard;
