import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  Check,
  X,
  Calendar,
  Video,
  Clock,
  User,
  Copy,
  ExternalLink,
  CheckCircle,
  XCircle,
  Inbox,
} from 'lucide-react';
import { useMeetings } from '../hooks/useMeetings.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import { formatDateTime, formatRelativeTime } from '../utils/dateFormatter.js';

export const InvitationsPage = () => {
  const navigate = useNavigate();
  const { invitations, loading, respondToInvitation } = useMeetings();
  const [activeTab, setActiveTab] = useState('all');
  const [copiedId, setCopiedId] = useState(null);

  const pendingList = invitations?.pending || [];
  const acceptedList = invitations?.accepted || [];
  const declinedList = invitations?.declined || [];
  const allList = invitations?.all || [];

  const getListForTab = () => {
    switch (activeTab) {
      case 'pending':
        return pendingList;
      case 'accepted':
        return acceptedList;
      case 'declined':
        return declinedList;
      default:
        return allList;
    }
  };

  const currentList = getListForTab();

  const handleCopyLink = (inv) => {
    const url = `${window.location.origin}/meet/${inv.meetingIdString || inv.meetingCode}`;
    navigator.clipboard.writeText(url);
    setCopiedId(inv._id || inv.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleJoin = (inv) => {
    navigate(`/meet/${inv.meetingIdString || inv.meetingCode}`);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Meeting Invitations
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Review, accept, or decline invitations from colleagues and registered users
        </p>
      </div>

      {/* Tabs Filter Bar: All first, followed by 3 options */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
        {/* 1. All */}
        <button
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
            activeTab === 'all'
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span>All ({allList.length})</span>
        </button>

        {/* 2. Pending Invitations */}
        <button
          onClick={() => setActiveTab('pending')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Pending Invitations</span>
          {pendingList.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === 'pending'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-600'
              }`}
            >
              {pendingList.length}
            </span>
          )}
        </button>

        {/* 3. Accepted */}
        <button
          onClick={() => setActiveTab('accepted')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
            activeTab === 'accepted'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <CheckCircle className="w-4 h-4" />
          <span>Accepted</span>
          <span className="text-[10px] opacity-80">({acceptedList.length})</span>
        </button>

        {/* 4. Declined */}
        <button
          onClick={() => setActiveTab('declined')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
            activeTab === 'declined'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <XCircle className="w-4 h-4" />
          <span>Declined</span>
          <span className="text-[10px] opacity-80">({declinedList.length})</span>
        </button>
      </div>

      {/* Invitations Content */}
      {loading ? (
        <div className="py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <LoadingSpinner size="md" text="Loading invitations..." />
        </div>
      ) : currentList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center">
          <Mail className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {activeTab === 'all' ? 'No invitations found' : `No ${activeTab} invitations`}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
            {activeTab === 'pending'
              ? "You don't have any pending meeting invites right now."
              : activeTab === 'all'
              ? "You haven't received any meeting invitations yet."
              : `No invitations under the ${activeTab} category.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {currentList.map((inv) => {
            const senderName = inv.sender?.name || inv.hostName || 'Organizer';
            const senderEmail = inv.sender?.email || inv.hostEmail || '';
            const isPending = inv.status === 'pending';
            const isAccepted = inv.status === 'accepted';
            const isDeclined = inv.status === 'declined';

            return (
              <div
                key={inv._id || inv.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* Meeting & Sender Details */}
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Video className="w-6 h-6" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {inv.meetingTitle}
                      </h4>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          isAccepted
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 border border-emerald-200 dark:border-emerald-800'
                            : isDeclined
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 border border-rose-200 dark:border-rose-800'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 border border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Invited by <span className="font-semibold text-slate-700 dark:text-slate-300">{senderName}</span>
                      {senderEmail && <span className="ml-1 text-slate-400">({senderEmail})</span>}
                    </p>

                    <div className="flex items-center gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatDateTime(inv.scheduledDate || inv.startTime)}
                      </span>
                      <span>•</span>
                      <span className="font-mono text-[11px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {inv.meetingCode}
                      </span>
                      <span>•</span>
                      <span className="text-[11px] text-slate-400">
                        Received {formatRelativeTime(inv.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Response Action Buttons */}
                <div className="flex items-center gap-2 shrink-0 self-stretch sm:self-auto justify-end sm:justify-start pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
                  {isPending ? (
                    <>
                      <button
                        type="button"
                        onClick={() => respondToInvitation(inv._id || inv.id, 'accepted')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Accept</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => respondToInvitation(inv._id || inv.id, 'declined')}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs transition cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Decline</span>
                      </button>
                    </>
                  ) : isAccepted ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(inv)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                        title="Copy Link"
                      >
                        {copiedId === (inv._id || inv.id) ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleJoin(inv)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
                      >
                        <span>Join Room</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => respondToInvitation(inv._id || inv.id, 'accepted')}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      Re-accept
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default InvitationsPage;
