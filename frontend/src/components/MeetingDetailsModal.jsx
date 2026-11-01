import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Copy,
  Check,
  Video,
  Calendar,
  Clock,
  User,
  Users,
  Shield,
  MessageSquare,
  Share2,
  Lock,
  Edit3,
  Trash2,
  ExternalLink,
  Mail,
  Send,
  Sparkles,
} from 'lucide-react';
import { formatDate, formatTime } from '../utils/dateFormatter.js';
import { meetingService } from '../services/meetingService.js';
import UserAvatar from './UserAvatar.jsx';

export const MeetingDetailsModal = ({
  isOpen,
  onClose,
  meeting,
  currentUser,
  onJoin,
  onEdit,
  onCancel,
}) => {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  if (!isOpen || !meeting) return null;

  const meetingUrl = `${window.location.origin}/meet/${meeting.meetingId || meeting.meetingCode}`;
  const isHost = meeting.hostId === currentUser?.firebaseUid;
  const isCancelled = meeting.status === 'cancelled';
  const isCompleted = meeting.status === 'completed';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(meetingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-5 sm:space-y-6">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-4 pr-8">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Video className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white truncate">
                {meeting.title}
              </h3>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full capitalize ${
                  isCancelled
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 border border-rose-200 dark:border-rose-900'
                    : isCompleted
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 border border-emerald-200 dark:border-emerald-800'
                }`}
              >
                {meeting.status || 'upcoming'}
              </span>
            </div>
            {meeting.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                {meeting.description}
              </p>
            )}
          </div>
        </div>

        {/* 6-Digit Meeting Code & URL Box */}
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-4 space-y-3">
          {/* 6-Digit Code Highlight */}
          {meeting.meetingCode && (
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-700/80">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  6-Digit Meeting Code
                </span>
                <span className="text-xl font-mono font-extrabold text-indigo-600 dark:text-indigo-400 tracking-wider">
                  {meeting.meetingCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(meeting.meetingCode);
                  setCopied('code');
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
              >
                {copied === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Code Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy 6-Digit Code</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Meeting URL */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold uppercase tracking-wider text-[10px]">
                Direct Meeting URL
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {meeting.meetingId}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={meetingUrl}
                className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 select-all"
              />
              <button
                onClick={handleCopyLink}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
              >
                {copied === true ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy URL</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Meeting Information Details */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-slate-400 font-medium flex items-center gap-1.5 mb-1">
              <Calendar className="w-3.5 h-3.5" /> Date
            </span>
            <p className="font-bold text-slate-800 dark:text-slate-200">
              {formatDate(meeting.scheduledDate || meeting.startTime)}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-slate-400 font-medium flex items-center gap-1.5 mb-1">
              <Clock className="w-3.5 h-3.5" /> Time & Duration
            </span>
            <p className="font-bold text-slate-800 dark:text-slate-200">
              {formatTime(meeting.startTime || meeting.scheduledDate)} ({meeting.durationMinutes || 45} mins)
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 col-span-2 flex items-center justify-between">
            <div>
              <span className="text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                <User className="w-3.5 h-3.5" /> Host
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200">
                {meeting.hostName || meeting.host?.name}{' '}
                <span className="text-slate-400 font-normal">
                  ({meeting.hostEmail || meeting.host?.email})
                </span>
              </p>
            </div>
            {isHost && (
              <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                You are Host
              </span>
            )}
          </div>
        </div>

        {/* Meeting Passcode if set */}
        {meeting.passcode && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Meeting Passcode Protected</span>
            </div>
            <code className="font-mono font-bold text-amber-900 dark:text-amber-200 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800">
              {meeting.passcode}
            </code>
          </div>
        )}

        {/* Meeting Settings */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Meeting Settings
          </h4>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" /> Waiting Room
              </span>
              <span className={`font-semibold ${meeting.settings?.waitingRoom ? 'text-emerald-500' : 'text-slate-400'}`}>
                {meeting.settings?.waitingRoom ? 'ON' : 'OFF'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5" /> Screen Sharing
              </span>
              <span className={`font-semibold ${meeting.settings?.participantScreenShare !== false ? 'text-emerald-500' : 'text-slate-400'}`}>
                {meeting.settings?.participantScreenShare !== false ? 'ON' : 'OFF'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> Meeting Chat
              </span>
              <span className={`font-semibold ${meeting.settings?.chatEnabled !== false ? 'text-emerald-500' : 'text-slate-400'}`}>
                {meeting.settings?.chatEnabled !== false ? 'ON' : 'OFF'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Participants
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {meeting.participants?.length || 1}
              </span>
            </div>
          </div>
        </div>

        {/* Email Delivery Logs & Attendees List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-indigo-500" />
              <span>Attendees & Invitations ({meeting.participants?.length || 1})</span>
            </h4>
            {isHost && !isCancelled && !isCompleted && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await meetingService.sendInvitations(
                      meeting.meetingId || meeting._id,
                      meeting.participants?.map((p) => ({ email: p.email, name: p.name })) || []
                    );
                    alert('Invitations resent successfully!');
                  } catch (e) {
                    alert('Failed to resend invitations');
                  }
                }}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
              >
                <Send className="w-3 h-3" />
                <span>Resend Emails</span>
              </button>
            )}
          </div>

          <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 p-2">
            {meeting.participants && meeting.participants.length > 0 ? (
              meeting.participants.map((p, i) => (
                <div key={p.userId || p.email || i} className="py-1.5 px-2 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar user={p} size="sm" showStatus={false} />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {p.name || p.email}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">{p.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {p.role || 'attendee'}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-1.5 py-0.2 rounded">
                      {p.invitationStatus || 'sent'}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 p-2 text-center">No participants registered.</p>
            )}
          </div>
        </div>

        {/* Bottom Action Buttons */}
        <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            {isHost && !isCancelled && !isCompleted && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit?.(meeting);
                  }}
                  className="p-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 cursor-pointer"
                  title="Edit Meeting"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Are you sure you want to cancel this meeting?')) {
                      onCancel?.(meeting.meetingId || meeting._id);
                      onClose();
                    }
                  }}
                  className="p-2.5 text-xs font-semibold rounded-xl border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition flex items-center gap-1.5 cursor-pointer"
                  title="Cancel Meeting"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(isCompleted || meeting.aiSummary?.isGenerated || meeting.aiSummary?.summary) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/meetings/${meeting.meetingId || meeting._id}/summary`);
                }}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md shadow-purple-600/20 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Summary</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Close
            </button>

            {!isCancelled && !isCompleted && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJoin?.(meeting.meetingId || meeting.meetingCode);
                }}
                className="px-5 py-2.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-500/20 transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>Join Meeting</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MeetingDetailsModal;
