import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  Users,
  Vote,
  Shield,
  Copy,
  Check,
  UserCheck,
  Video,
  FileText,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import analyticsService from '../../services/analyticsService.js';
import { formatDate, formatTime, formatDateTime } from '../../utils/dateFormatter.js';
import UserAvatar from '../UserAvatar.jsx';

export const MeetingDetailModal = ({ meetingId, onClose }) => {
  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(false);
  const [activeTab, setActiveTab] = useState('attendees'); // 'attendees' | 'polls'

  useEffect(() => {
    if (!meetingId) return;
    let isMounted = true;
    setLoading(true);
    setError(null);

    analyticsService
      .getMeetingDetails(meetingId)
      .then((data) => {
        if (isMounted) {
          setMeeting(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err?.response?.data?.message || err?.message || 'Failed to load meeting details');
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [meetingId]);

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  if (!meetingId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div
        className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/30">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                  meeting?.status === 'completed'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400'
                    : meeting?.status === 'ongoing'
                    ? 'bg-emerald-500 text-white animate-pulse'
                    : meeting?.status === 'cancelled'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-400'
                    : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-400'
                }`}
              >
                {meeting?.status || 'Meeting'}
              </span>

              <button
                type="button"
                onClick={() => handleCopy(meeting?.meetingId || meetingId)}
                className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 bg-white dark:bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                title="Click to copy meeting ID"
              >
                <span>ID: {meeting?.meetingId || meetingId}</span>
                {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              {loading ? 'Loading meeting analytics...' : meeting?.title || 'Untitled Meeting'}
            </h2>

            {meeting?.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {meeting.description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="grid grid-cols-3 gap-3">
                <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
                <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
                <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
              </div>
              <div className="h-48 bg-slate-100 dark:bg-slate-800/50 rounded-xl"></div>
            </div>
          ) : error ? (
            <div className="py-12 text-center space-y-3">
              <AlertCircle className="w-10 h-10 mx-auto text-rose-500" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Close and return to table
              </button>
            </div>
          ) : (
            <>
              {/* Quick Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <Clock className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Duration</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {meeting.durationFormatted || `${meeting.durationMinutes}m`}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <Users className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Attendees</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {meeting.attendeesCount}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      / {meeting.invitedCount > 0 ? meeting.invitedCount : meeting.attendeesCount} invited
                    </span>
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <Vote className="w-3.5 h-3.5 text-purple-500" />
                    <span>Live Polls</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {meeting.polls?.length || 0}{' '}
                    <span className="text-[11px] font-normal text-slate-400">created</span>
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <Calendar className="w-3.5 h-3.5 text-amber-500" />
                    <span>Date & Time</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {meeting.startTime ? formatDateTime(meeting.startTime) : 'N/A'}
                  </p>
                </div>
              </div>

              {/* Host & Timestamps Card */}
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    user={meeting.host}
                    name={meeting.host?.name || 'Host'}
                    className="w-10 h-10 rounded-full text-sm font-bold bg-indigo-600 text-white flex items-center justify-center shrink-0"
                  />
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Meeting Host
                    </span>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {meeting.host?.name || 'Meeting Host'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {meeting.host?.email || 'Host Account'}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="font-medium text-slate-700 dark:text-slate-300">Started: </span>
                    <span>{meeting.startTime ? formatDateTime(meeting.startTime) : 'Not recorded'}</span>
                  </div>
                  <div>
                    <span className="font-medium text-slate-700 dark:text-slate-300">Ended: </span>
                    <span>{meeting.endTime ? formatDateTime(meeting.endTime) : (meeting.status === 'ongoing' ? 'Still ongoing' : 'N/A')}</span>
                  </div>
                </div>
              </div>

              {/* Tabs for Attendees and Polls */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveTab('attendees')}
                    className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                      activeTab === 'attendees'
                        ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                        : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Participant Attendance ({meeting.attendees?.length || 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('polls')}
                    className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                      activeTab === 'polls'
                        ? 'border-purple-600 text-purple-600 dark:text-purple-400'
                        : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
                    }`}
                  >
                    <Vote className="w-3.5 h-3.5" />
                    <span>Meeting Polls ({meeting.polls?.length || 0})</span>
                  </button>
                </div>

                {/* Attendee Tab Content */}
                {activeTab === 'attendees' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Server-side join/leave records deduplicated by participant</span>
                      <span>{meeting.attendees?.length || 0} unique attendees</span>
                    </div>

                    {!meeting.attendees || meeting.attendees.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50/60 dark:bg-slate-900/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                        No attendee records logged for this session.
                      </div>
                    ) : (
                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                        {meeting.attendees.map((att, idx) => (
                          <div
                            key={att.userId || att.email || idx}
                            className="p-3 bg-white dark:bg-[#12141a] flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                user={att}
                                name={att.name || 'Participant'}
                                className="w-8 h-8 rounded-full text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                  {att.name || 'Participant'}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {att.email || 'No email registered'}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {att.durationMinutes ? `${att.durationMinutes} mins` : 'Attended'}
                              </span>
                              {att.joinedAt && (
                                <span className="block text-[10px] text-slate-400">
                                  Joined {formatTime(att.joinedAt)}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Polls Tab Content */}
                {activeTab === 'polls' && (
                  <div className="space-y-4">
                    {!meeting.polls || meeting.polls.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50/60 dark:bg-slate-900/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                        No live polls were conducted during this meeting.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {meeting.polls.map((poll, pIdx) => (
                          <div
                            key={poll.pollId || pIdx}
                            className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <h5 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                                {poll.question}
                              </h5>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {poll.isAnonymous && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-medium">
                                    Anonymous
                                  </span>
                                )}
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                                  {poll.totalVoters} votes
                                </span>
                              </div>
                            </div>

                            <div className="space-y-2 pt-1">
                              {(poll.options || []).map((opt, oIdx) => (
                                <div key={opt.id || oIdx} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                                      {opt.text}
                                    </span>
                                    <span className="text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                                      {opt.voteCount} votes ({opt.percentage}%)
                                    </span>
                                  </div>
                                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-purple-600 rounded-full"
                                      style={{ width: `${opt.percentage}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default MeetingDetailModal;
