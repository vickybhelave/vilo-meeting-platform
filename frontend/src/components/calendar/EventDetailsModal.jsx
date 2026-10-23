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
} from 'lucide-react';
import { formatTimeRange } from '../../utils/calendarLayout.js';
import UserAvatar from '../UserAvatar.jsx';

export const EventDetailsModal = ({
  isOpen,
  onClose,
  meeting,
  currentUser,
  onJoin,
  onEdit,
  onCancel,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen || !meeting) return null;

  const isBusySlot = meeting.isBusyOnly || meeting.privacy === 'busy_only';
  const meetingCode = meeting.meetingId || meeting.meetingCode;
  const meetingUrl = meetingCode ? `${window.location.origin}/meet/${meetingCode}` : '';
  const isHost = currentUser && (meeting.hostId === currentUser.firebaseUid || meeting.hostId === currentUser._id || meeting.hostId === currentUser.id);
  const isCancelled = meeting.status === 'cancelled';
  const isCompleted = meeting.status === 'completed';
  const isOngoing = meeting.status === 'ongoing' || meeting.status === 'active';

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top colored strip / banner */}
        <div
          className="h-4 w-full"
          style={{ backgroundColor: meeting.color || '#3b82f6' }}
        />

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Header row: Status badges & action icons */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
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
              {!isCancelled && !isCompleted && !isOngoing && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60">
                  Scheduled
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
                  title="Edit meeting"
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              )}
              {isHost && !isCancelled && onCancel && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Are you sure you want to cancel this meeting?')) {
                      onCancel(meeting._id || meeting.id);
                      onClose();
                    }
                  }}
                  title="Cancel meeting"
                  className="p-1.5 rounded-full hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-500 hover:text-rose-700 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Title */}
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isBusySlot ? 'Busy Slot' : meeting.title || 'Untitled Meeting'}
            </h2>
            {isBusySlot && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                Event details are private according to calendar sharing preferences.
              </p>
            )}
          </div>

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

          {!isBusySlot && (
            <>
              {/* Meeting Code & Quick Copy */}
              {meetingCode && (
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Meeting Code
                    </span>
                    <p className="text-lg font-mono font-bold text-slate-900 dark:text-white tracking-wider">
                      {meetingCode}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-200 flex items-center gap-1 shadow-2xs transition"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1 shadow-2xs transition"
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
                    <span>Description</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl whitespace-pre-wrap leading-relaxed">
                    {meeting.description}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action: Join button */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Close
          </button>

          {!isBusySlot && meetingCode && !isCancelled && (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onJoin) onJoin(meeting);
                else window.location.href = `/meet/${meetingCode}`;
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-md shadow-blue-500/20 transition"
            >
              <Video className="w-4 h-4" />
              Join Meeting
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default EventDetailsModal;
