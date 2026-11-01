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
  Sparkles,
  Play,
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

  // Host calculation matching DashboardPage
  const uid = currentUser?.firebaseUid || currentUser?.uid || currentUser?._id;
  const uEmail = (currentUser?.email || '').toLowerCase().trim();
  const isHost =
    meeting.hostId === uid ||
    meeting.host?.userId === uid ||
    (uEmail &&
      (meeting.hostEmail?.toLowerCase() === uEmail ||
        meeting.host?.email?.toLowerCase() === uEmail));

  // Time window calculations
  const nowMs = Date.now();
  const startMs = new Date(meeting.startTime || meeting.scheduledDate).getTime();
  const endMs = meeting.endTime
    ? new Date(meeting.endTime).getTime()
    : startMs + (meeting.durationMinutes || 45) * 60000;

  const isCancelled = meeting.status === 'cancelled';
  const isMissed = Boolean(meeting.isMissed);
  const isEnded = isRecent || meeting.status === 'completed' || (!isNaN(endMs) && nowMs > endMs);
  const isLive =
    meeting.status === 'ongoing' ||
    (!isNaN(startMs) && !isNaN(endMs) && nowMs >= startMs - 5 * 60000 && nowMs <= endMs);

  const hasSummary = Boolean(meeting.aiSummary?.summary);
  const hasRecordings = Boolean(meeting.recordings?.length);
  const participantCount = meeting.participants?.length || 1;

  let statusBadgeText = 'Waiting to Start';
  let statusBadgeClass =
    'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/60 dark:border-indigo-900/60';

  if (isMissed) {
    statusBadgeText = 'Missed';
    statusBadgeClass =
      'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/70 font-bold border border-rose-200/60 dark:border-rose-900/60';
  } else if (isCancelled) {
    statusBadgeText = 'Cancelled';
    statusBadgeClass =
      'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/70 border border-rose-200/60 dark:border-rose-900/60';
  } else if (isEnded) {
    statusBadgeText = 'Meeting Ended';
    statusBadgeClass =
      'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60';
  } else if (isLive) {
    statusBadgeText = 'Join Meeting';
    statusBadgeClass =
      'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 font-bold border border-emerald-200/60 dark:border-emerald-900/60';
  } else {
    statusBadgeText = 'Upcoming / Waiting to Start';
    statusBadgeClass =
      'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/60 dark:border-indigo-900/60';
  }

  const handleCopyCode = (e) => {
    e.stopPropagation();
    if (meeting.meetingCode) {
      navigator.clipboard.writeText(meeting.meetingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleJoinClick = (e) => {
    e.stopPropagation();
    if (meeting.meetingProvider === 'external' && meeting.externalMeetingUrl) {
      window.location.href = meeting.externalMeetingUrl;
    } else {
      onJoin?.(meeting.meetingId || meeting.meetingCode, meeting);
    }
  };

  return (
    <div
      className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 transition-all duration-200 flex flex-col justify-between group shadow-xs hover:shadow-md ${
        isMissed
          ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/20 dark:bg-rose-950/10'
          : isLive
          ? 'border-emerald-500/60 dark:border-emerald-500/40 ring-1 ring-emerald-500/20'
          : isToday && !isCancelled && !isEnded
          ? 'border-indigo-500/60 dark:border-indigo-500/40 ring-1 ring-indigo-500/20'
          : isCancelled
          ? 'border-rose-200 dark:border-rose-950 opacity-70'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div className="space-y-3.5">
        {/* Top Header: Icon + Title + Host */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0 mt-0.5 ${
                isMissed || isCancelled
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                  : isLive
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                  : isToday && !isEnded
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : isEnded
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  : 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-colors'
              }`}
            >
              <Video className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <h4 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate leading-snug">
                {meeting.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Host:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {meeting.hostName || meeting.host?.name || 'Host'}
                </span>
                {isHost && (
                  <span className="ml-1.5 text-[10px] bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 font-bold px-1.5 py-0.2 rounded">
                    You
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Host Edit & Cancel Controls */}
          {isHost && !isCancelled && !isEnded && (
            <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(meeting);
                }}
                title="Edit meeting"
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Cancel meeting "${meeting.title}"?`)) {
                    onCancel?.(meeting.meetingId || meeting._id);
                  }
                }}
                title="Cancel meeting"
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Badges Strip: Status, Provider, Summary, Recording */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Status Badge */}
          <span
            className={`text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 font-semibold ${statusBadgeClass}`}
          >
            {isLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
            <span>{statusBadgeText}</span>
          </span>

          {/* External Provider Badge */}
          {meeting.meetingProvider === 'external' && (
            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/60 dark:border-amber-900/60 px-1.5 py-0.2 rounded flex items-center gap-1">
              <ExternalLink className="w-2.5 h-2.5" />
              <span>External Link</span>
            </span>
          )}

          {/* AI Summary Badge */}
          {hasSummary && (
            <span className="text-[10px] font-semibold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60 border border-violet-200/60 dark:border-violet-900/60 px-1.5 py-0.2 rounded flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5" />
              <span>AI Summary</span>
            </span>
          )}

          {/* Recording Badge */}
          {hasRecordings && (
            <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 border border-sky-200/60 dark:border-sky-900/60 px-1.5 py-0.2 rounded flex items-center gap-1">
              <Play className="w-2.5 h-2.5" />
              <span>Recorded</span>
            </span>
          )}
        </div>

        {meeting.description && (
          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {meeting.description}
          </p>
        )}

        {/* Date, Time, Duration & Attendees */}
        <div className="space-y-1.5 py-2.5 border-y border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{formatDate(meeting.scheduledDate || meeting.startTime)}</span>
            </div>
            {meeting.passcode && (
              <span className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-mono">
                <Lock className="w-3 h-3" /> Passcode
              </span>
            )}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {formatTime(meeting.startTime || meeting.scheduledDate)}
              </span>
              <span className="text-slate-400 font-normal">
                ({meeting.durationMinutes || 45} mins)
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {participantCount} attendee{participantCount > 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Meeting Code + Action Buttons */}
      <div className="mt-4 pt-1 space-y-3">
        {/* Meeting Code Box with Copy */}
        <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 px-2.5 py-1.5 rounded-xl">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 font-medium">Code:</span>
            <code className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
              {meeting.meetingCode || '------'}
            </code>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy 6-digit code"
            className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-md transition cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDetails?.(meeting)}
            className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Info className="w-3.5 h-3.5 text-slate-400" />
            <span>Details</span>
          </button>

          {!isCancelled && (
            <button
              type="button"
              onClick={handleJoinClick}
              className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                isEnded
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20'
              }`}
            >
              <span>{isEnded ? 'Reopen' : 'Join Meeting'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MeetingCard;
