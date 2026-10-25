import React, { useState, useMemo } from 'react';
import {
  History,
  Copy,
  Check,
  Calendar,
  Users,
  Clock,
  Sparkles,
  Video,
  FileText,
  Search,
  Filter,
  Download,
  ChevronDown,
  ChevronUp,
  User,
  Shield,
  Eye,
  X,
  AlertCircle,
} from 'lucide-react';
import { useMeetings } from '../hooks/useMeetings.js';
import { useAuth } from '../hooks/useAuth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { formatDate, formatTime, formatDateTime } from '../utils/dateFormatter.js';
import UserAvatar from '../components/UserAvatar.jsx';

export const MeetingHistoryPage = () => {
  const { user } = useAuth();
  const { meetings, loading } = useMeetings();
  const allMeetings = meetings?.all || [];

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'completed' | 'ongoing' | 'cancelled' | 'missed'
  const [copiedCode, setCopiedCode] = useState(null);
  const [selectedMeetingSummary, setSelectedMeetingSummary] = useState(null);
  const [expandedParticipantsMeetingId, setExpandedParticipantsMeetingId] = useState(null);

  const handleCopy = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const isMeetingMissed = (item, currentUser) => {
    if (!item) return false;
    if (item.status === 'cancelled') return false;
    if (item.isMissed) return true;

    if (!currentUser) return false;
    const uid = currentUser.firebaseUid || currentUser.uid || currentUser._id;
    const uEmail = (currentUser.email || '').toLowerCase().trim();

    const isHost =
      item.hostId === uid ||
      item.host?.userId === uid ||
      (uEmail && (item.hostEmail?.toLowerCase() === uEmail || item.host?.email?.toLowerCase() === uEmail));

    const participant = Array.isArray(item.participants)
      ? item.participants.find(
          (p) =>
            (uid && (p.userId === uid || p._id === uid)) ||
            (uEmail && p.email?.toLowerCase().trim() === uEmail)
        )
      : null;

    // If an attendee explicitly declined, they didn't miss it
    if (participant?.invitationStatus === 'declined') return false;

    // Check if user ever joined
    let hasJoined = false;
    if (isHost) {
      const hostP = Array.isArray(item.participants)
        ? item.participants.find(
            (p) =>
              p.role === 'host' ||
              (uid && (p.userId === uid || p._id === uid)) ||
              (uEmail && p.email?.toLowerCase().trim() === uEmail)
          )
        : null;
      hasJoined = Boolean(hostP?.joinedAt || hostP?.sessionId || hostP?.leftAt);
    } else {
      hasJoined = Boolean(participant?.joinedAt || participant?.sessionId || participant?.leftAt);
    }

    if (hasJoined) return false;

    const nowTime = Date.now();
    const mStart = new Date(item.startTime || item.startDateTime || item.scheduledDate).getTime();
    if (isNaN(mStart)) return false;

    const durationMs = (Number(item.durationMinutes) || 45) * 60000;
    const mEnd = new Date(item.endTime || item.endDateTime || mStart + durationMs).getTime();

    const hasAnyJoined =
      Array.isArray(item.participants) &&
      item.participants.some((p) => Boolean(p.joinedAt || p.sessionId || p.leftAt));

    const isPast =
      item.status === 'completed' ||
      nowTime >= mEnd ||
      (nowTime >= mStart + 15 * 60000 && item.status !== 'ongoing' && !hasAnyJoined);

    return isPast;
  };

  const missedCount = useMemo(() => {
    return allMeetings.filter((item) => isMeetingMissed(item, user)).length;
  }, [allMeetings, user]);

  const filteredMeetings = useMemo(() => {
    return allMeetings.filter((item) => {
      const titleMatch = (item.title || '').toLowerCase().includes(searchQuery.toLowerCase());
      const idMatch =
        (item.meetingId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.meetingCode || '').toLowerCase().includes(searchQuery.toLowerCase());
      const hostMatch = (item.hostName || item.host?.name || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesSearch = titleMatch || idMatch || hostMatch;
      if (!matchesSearch) return false;

      const missed = isMeetingMissed(item, user);

      if (statusFilter === 'all') return true;
      if (statusFilter === 'missed') return missed;
      if (statusFilter === 'completed') return item.status === 'completed' && !missed;
      return item.status === statusFilter && !missed;
    });
  }, [allMeetings, searchQuery, statusFilter, user]);

  const formatDuration = (mins) => {
    if (!mins && mins !== 0) return '45 mins';
    const hours = Math.floor(mins / 60);
    const remainingMins = mins % 60;
    if (hours > 0) {
      return `${hours}h ${remainingMins > 0 ? `${remainingMins}m` : ''}`;
    }
    return `${mins} mins`;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <History className="w-5 h-5" />
            </div>
            <span>Meeting History</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Browse previous meetings, review participants, recording assets, and AI summaries
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 font-medium">
            Total Logs: <strong className="text-slate-900 dark:text-white">{allMeetings.length}</strong>
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by title, ID, code, or host..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {[
            { key: 'all', label: 'All Status' },
            { key: 'completed', label: 'Completed' },
            { key: 'ongoing', label: 'Ongoing' },
            { key: 'cancelled', label: 'Cancelled' },
            { key: 'missed', label: 'Missed', count: missedCount },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                statusFilter === f.key
                  ? f.key === 'missed'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{f.label}</span>
              {f.count !== undefined && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full transition ${
                    statusFilter === f.key
                      ? 'bg-white/20 text-white'
                      : f.count > 0
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {f.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content State */}
      {loading ? (
        <div className="py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <LoadingSpinner size="md" text="Loading complete meeting history..." />
        </div>
      ) : filteredMeetings.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center">
          {statusFilter === 'missed' ? (
            <AlertCircle className="w-12 h-12 text-rose-400 mx-auto mb-3" />
          ) : (
            <History className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          )}
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {statusFilter === 'missed' ? 'No missed meetings' : 'No meeting records found'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
            {statusFilter === 'missed'
              ? 'Great job! You have attended all your accepted meeting invitations on schedule.'
              : searchQuery || statusFilter !== 'all'
              ? 'No meetings match your current search and filter criteria.'
              : 'Your meeting history will accumulate here as you host or participate in meetings.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMeetings.map((item) => {
            const meetingId = item._id || item.meetingId || item.meetingCode;
            const participants = item.participants || [];
            const participantCount = item.participantCount || participants.length || 1;
            const isExpanded = expandedParticipantsMeetingId === meetingId;
            const hasAiSummary = Boolean(item.aiSummary?.summary);
            const hasRecordings = Array.isArray(item.recordings) && item.recordings.length > 0;
            const isMissed = isMeetingMissed(item, user);

            const hostName = item.hostName || item.host?.name || 'Organizer';
            const hostEmail = item.hostEmail || item.host?.email || '';

            return (
              <div
                key={meetingId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition hover:shadow-md space-y-3"
              >
                {isMissed && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-medium">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>
                      {item.hostId === (user?.firebaseUid || user?.uid || user?._id)
                        ? 'This scheduled meeting was not joined or conducted before its scheduled window elapsed.'
                        : 'You were invited to this meeting, but did not join before the session concluded.'}
                    </span>
                  </div>
                )}

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Meeting Core Metadata */}
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="font-bold text-slate-900 dark:text-white text-base truncate">
                        {item.title}
                      </h2>
                      {isMissed ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          <span>Missed</span>
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            item.status === 'completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                              : item.status === 'cancelled'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                              : item.status === 'ongoing'
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 animate-pulse'
                              : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                          }`}
                        >
                          {item.status || 'completed'}
                        </span>
                      )}
                      {hasAiSummary && (
                        <span className="text-[10px] font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          <span>AI Summary</span>
                        </span>
                      )}
                      {hasRecordings && (
                        <span className="text-[10px] font-semibold bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Video className="w-3 h-3" />
                          <span>{item.recordings.length} Recording{item.recordings.length > 1 ? 's' : ''}</span>
                        </span>
                      )}
                    </div>

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-600 dark:text-slate-400 pt-1">
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">Meeting ID</span>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono">
                          <code className="text-slate-800 dark:text-slate-200 text-xs font-semibold">
                            {item.meetingCode || item.meetingId}
                          </code>
                          <button
                            onClick={() => handleCopy(item.meetingCode || item.meetingId)}
                            className="p-1 hover:text-indigo-600 cursor-pointer"
                            title="Copy code"
                          >
                            {copiedCode === (item.meetingCode || item.meetingId) ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3 text-slate-400" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">Host</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <UserAvatar user={{ name: hostName, profilePhoto: item.host?.photo }} size="xs" />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {hostName}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">Start & End Time</span>
                        <div className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">
                          <span>{formatTime(item.startTime || item.scheduledDate)}</span>
                          {item.endTime && (
                            <span className="text-slate-400"> - {formatTime(item.endTime)}</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">Duration & Attendees</span>
                        <div className="text-slate-800 dark:text-slate-200 font-medium mt-0.5 flex items-center gap-2">
                          <span>{formatDuration(item.durationMinutes)}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold">
                            <Users className="w-3 h-3" />
                            {participantCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                    {hasAiSummary && (
                      <button
                        onClick={() => setSelectedMeetingSummary(item)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 hover:bg-violet-100 transition cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>View Summary</span>
                      </button>
                    )}

                    <button
                      onClick={() =>
                        setExpandedParticipantsMeetingId(isExpanded ? null : meetingId)
                      }
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Participants ({participantCount})</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Participants Drawer */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 animate-fadeIn">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>Attending Participants</span>
                    </h3>

                    {participants.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        Host recorded: {hostName} ({hostEmail})
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {participants.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs"
                          >
                            <UserAvatar user={{ name: p.name, email: p.email, profilePhoto: p.photo }} size="xs" />
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {p.name || 'Participant'}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {p.email || 'Email not recorded'}
                              </p>
                            </div>
                            <span className="text-[10px] font-mono capitalize px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {p.role || 'attendee'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* AI Summary Modal */}
      {selectedMeetingSummary && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[85vh] overflow-y-auto space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    AI Meeting Summary
                  </h3>
                  <p className="text-xs text-slate-400">{selectedMeetingSummary.title}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedMeetingSummary(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1">
                  Executive Summary
                </h4>
                <p className="bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 whitespace-pre-wrap">
                  {selectedMeetingSummary.aiSummary?.summary}
                </p>
              </div>

              {selectedMeetingSummary.aiSummary?.keyPoints?.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2 text-indigo-600 dark:text-indigo-400">
                    Key Points
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {selectedMeetingSummary.aiSummary.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedMeetingSummary.aiSummary?.decisions?.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2 text-emerald-600 dark:text-emerald-400">
                    Decisions Made
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {selectedMeetingSummary.aiSummary.decisions.map((dec, i) => (
                      <li key={i}>{dec}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedMeetingSummary.aiSummary?.actionItems?.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2 text-violet-600 dark:text-violet-400">
                    Action Items
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {selectedMeetingSummary.aiSummary.actionItems.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedMeetingSummary.aiSummary?.questions?.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2 text-amber-600 dark:text-amber-400">
                    Questions & Next Steps
                  </h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {selectedMeetingSummary.aiSummary.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedMeetingSummary(null)}
                className="px-5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs hover:bg-slate-200 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingHistoryPage;
