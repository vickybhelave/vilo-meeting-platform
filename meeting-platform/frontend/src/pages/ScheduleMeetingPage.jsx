import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Lock,
  Shield,
  Share2,
  MessageSquare,
  Sparkles,
  Check,
  Copy,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react';
import { useMeetings } from '../hooks/useMeetings.js';
import UserSearchSelect from '../components/UserSearchSelect.jsx';

export const ScheduleMeetingPage = () => {
  const navigate = useNavigate();
  const { scheduleMeeting } = useMeetings();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:45');
  const [passcode, setPasscode] = useState('');
  const [selectedInvitees, setSelectedInvitees] = useState([]);
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [participantScreenShare, setParticipantScreenShare] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [loading, setLoading] = useState(false);

  // Success state
  const [createdMeeting, setCreatedMeeting] = useState(null);
  const [copied, setCopied] = useState(false);

  const generateRandomPasscode = () => {
    const num = Math.floor(100000 + Math.random() * 900000).toString();
    setPasscode(num);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !date || !startTime) return;

    setLoading(true);
    try {
      const startDateTime = new Date(`${date}T${startTime}:00`);
      const endDateTime = endTime ? new Date(`${date}T${endTime}:00`) : null;
      const durationMins = endDateTime && endDateTime > startDateTime
        ? Math.round((endDateTime - startDateTime) / 60000)
        : 45;

      const meeting = await scheduleMeeting({
        title: title.trim(),
        description: description.trim(),
        scheduledDate: startDateTime,
        startTime: startDateTime,
        endTime: endDateTime || new Date(startDateTime.getTime() + durationMins * 60000),
        durationMinutes: durationMins,
        passcode: passcode.trim(),
        invitees: selectedInvitees,
        settings: {
          waitingRoom,
          participantScreenShare,
          chatEnabled,
        },
      });

      setCreatedMeeting(meeting);
    } catch (err) {
      console.error(err);
      alert(typeof err === 'string' ? err : 'Failed to schedule meeting');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!createdMeeting) return;
    const url = `${window.location.origin}/meet/${createdMeeting.meetingId || createdMeeting.meetingCode}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-3xl mx-auto pb-16 space-y-6">
      {/* Header Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>

        <span className="text-xs text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-950/80 px-2.5 py-1 rounded-full border border-indigo-200 dark:border-indigo-800">
          MongoDB Persistent
        </span>
      </div>

      {!createdMeeting ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Schedule a New Meeting
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure your meeting agenda, security controls, and invite registered participants
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Title & Description */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Meeting Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Quarterly Product Architecture Review"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Description / Agenda (Optional)
                </label>
                <textarea
                  rows="3"
                  placeholder="Outline key discussion topics or attach reference materials..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                />
              </div>
            </div>

            {/* Date and Time Fields */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-4">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-indigo-500" />
                <span>Date & Time</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Meeting Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    End Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Passcode Security */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Meeting Passcode (Optional)
                </label>
                <button
                  type="button"
                  onClick={generateRandomPasscode}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                >
                  Generate 6-digit Code
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  placeholder="e.g. 849204"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Participant Invitation with User Search */}
            <UserSearchSelect
              selectedUsers={selectedInvitees}
              onSelectedChange={setSelectedInvitees}
            />

            {/* Meeting Settings Switches */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Meeting Control Settings
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Waiting Room */}
                <label className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <Shield className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-semibold">Waiting Room</p>
                      <p className="text-[10px] text-slate-400">Admit attendees</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={waitingRoom}
                    onChange={(e) => setWaitingRoom(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </label>

                {/* Screen Share */}
                <label className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <Share2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-semibold">Screen Sharing</p>
                      <p className="text-[10px] text-slate-400">Allow for all</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={participantScreenShare}
                    onChange={(e) => setParticipantScreenShare(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </label>

                {/* Chat */}
                <label className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <MessageSquare className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-semibold">Meeting Chat</p>
                      <p className="text-[10px] text-slate-400">Allow messaging</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={chatEnabled}
                    onChange={(e) => setChatEnabled(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="px-5 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !title.trim()}
                className="px-6 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-md shadow-indigo-500/20 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Scheduling...' : 'Save & Schedule Meeting'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Confirmation Card */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl text-center space-y-5 animate-fadeIn">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-md">
            <Sparkles className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Meeting Scheduled Successfully!
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Invitations have been dispatched to registered participants and saved in MongoDB.
            </p>
          </div>

          <div className="max-w-md mx-auto bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-left space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-medium">Meeting Title:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {createdMeeting.title}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-medium">Meeting Code:</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {createdMeeting.meetingCode}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-medium">Meeting ID:</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">
                {createdMeeting.meetingId}
              </span>
            </div>

            {createdMeeting.passcode && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-medium">Passcode:</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  {createdMeeting.passcode}
                </span>
              </div>
            )}
          </div>

          <div className="max-w-md mx-auto flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span>Invitation Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Meeting Link</span>
                </>
              )}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Go to Dashboard
              </button>

              <button
                type="button"
                onClick={() => navigate(`/meet/${createdMeeting.meetingId || createdMeeting.meetingCode}`)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 cursor-pointer"
              >
                <span>Enter Room</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScheduleMeetingPage;
