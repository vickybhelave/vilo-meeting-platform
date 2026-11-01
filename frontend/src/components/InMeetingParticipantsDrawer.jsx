import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Crown,
  ShieldCheck,
  Hand,
  MoreVertical,
  UserX,
  Shield,
  UserPlus,
  Search,
  Loader2,
  Check,
  Mail,
  UserCheck,
} from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';
import { userService } from '../services/userService.js';
import { meetingService } from '../services/meetingService.js';
import soundService from '../services/soundService.js';

export const InMeetingParticipantsDrawer = ({
  isOpen,
  onClose,
  meetingId = '',
  meetingCode = '',
  localUser,
  role = 'PARTICIPANT', // 'HOST' | 'CO_HOST' | 'PARTICIPANT'
  remoteParticipants = new Map(),
  waitingParticipants = [],
  isMeetingLocked = false,
  screenShareAllowed = true,
  chatAllowed = true,
  waitingRoomEnabled = false,
  isLocalAudioMuted,
  isLocalVideoMuted,
  isLocalHandRaised,
  handRaisedOrderMap = new Map(),
  onAdmit,
  onReject,
  onAdmitAll,
  onMuteParticipant,
  onMuteAll,
  onStopParticipantVideo,
  onStopAllCameras,
  onAllowUnmute,
  onAllowCamera,
  isAudioLockedByHost = false,
  isVideoLockedByHost = false,
  onRemoveParticipant,
  onAssignCoHost,
  onRemoveCoHost,
  onLockMeeting,
  onToggleScreenSharePermission,
  onToggleChatPermission,
  onToggleWaitingRoom,
  onOpenBreakoutRooms,
  onTransferHost,
  onEndMeetingForAll,
  onLowerHand,
  onOpenAddPeople,
}) => {
  const [activeMenuSocketId, setActiveMenuSocketId] = useState(null);
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [invitingEmail, setInvitingEmail] = useState(null);
  const [invitedEmails, setInvitedEmails] = useState(new Set());
  const [inviteSuccessNotice, setInviteSuccessNotice] = useState('');

  // Reset state on drawer open/close
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setDirectoryUsers([]);
      setInviteSuccessNotice('');
      setActiveMenuSocketId(null);
      setConfirmRemoveTarget(null);
    }
  }, [isOpen]);

  const normalizedRole = (role || '').toString().toLowerCase().replace(/[-_]/g, '');
  const isHost = normalizedRole === 'host';
  const isCoHost = normalizedRole === 'cohost';
  const canModerate = isHost || isCoHost;

  const remoteList = Array.from(remoteParticipants.values());
  const totalLiveCount = 1 + remoteList.length;

  const trimmedQuery = searchQuery.trim().toLowerCase();

  // Filter local user
  const localUserName = (localUser?.name || 'You').toLowerCase();
  const localUserEmail = (localUser?.email || '').toLowerCase();
  const isLocalMatch =
    !trimmedQuery ||
    localUserName.includes(trimmedQuery) ||
    localUserEmail.includes(trimmedQuery) ||
    'you'.includes(trimmedQuery);

  // Filter remote attendees
  const filteredRemoteList = remoteList.filter((p) => {
    if (!trimmedQuery) return true;
    const name = (p.user?.name || '').toLowerCase();
    const email = (p.user?.email || '').toLowerCase();
    const uRole = (p.user?.role || '').toLowerCase();
    return name.includes(trimmedQuery) || email.includes(trimmedQuery) || uRole.includes(trimmedQuery);
  });

  // Filter waiting participants
  const filteredWaitingList = waitingParticipants.filter((w) => {
    if (!trimmedQuery) return true;
    const name = (w.user?.name || '').toLowerCase();
    const email = (w.user?.email || '').toLowerCase();
    return name.includes(trimmedQuery) || email.includes(trimmedQuery);
  });

  const matchedJoinedCount = (isLocalMatch ? 1 : 0) + filteredRemoteList.length;

  // Search platform directory users who are NOT yet in the meeting
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setDirectoryUsers([]);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        setLoadingDirectory(true);
        const results = await userService.searchUsers(q);
        if (!active) return;
        const list = Array.isArray(results) ? results : [];

        // Collect all emails currently in meeting to exclude them
        const inCallEmails = new Set();
        if (localUser?.email) inCallEmails.add(localUser.email.toLowerCase().trim());
        remoteList.forEach((p) => {
          if (p.user?.email) inCallEmails.add(p.user.email.toLowerCase().trim());
        });

        const filtered = list.filter((u) => {
          const uEmail = (u?.email || '').toLowerCase().trim();
          if (!uEmail || inCallEmails.has(uEmail)) return false;
          if (uEmail.endsWith('@meetflow.io') || uEmail.endsWith('@vilo.test') || uEmail.endsWith('@example.com')) return false;
          return true;
        });

        setDirectoryUsers(filtered);
      } catch (err) {
        console.warn('Directory search notice:', err?.message || err);
      } finally {
        if (active) setLoadingDirectory(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, localUser?.email, remoteParticipants]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isQueryValidEmail = emailRegex.test(trimmedQuery);
  const isEmailAlreadyInDirectory = directoryUsers.some(
    (u) => (u?.email || '').toLowerCase().trim() === trimmedQuery
  );

  const handleInviteUser = async (targetUser) => {
    const email = (typeof targetUser === 'string' ? targetUser : targetUser?.email || '').trim();
    if (!email) return;

    setInvitingEmail(email);
    try {
      const targetId = meetingCode || meetingId;
      const userObj = typeof targetUser === 'object' ? targetUser : { email, name: email.split('@')[0] };
      await meetingService.sendInvitations(targetId, [userObj]);
      try {
        soundService.playMessageSound('invite_sent_' + Date.now());
      } catch (e) {}
      setInvitedEmails((prev) => new Set([...prev, email.toLowerCase()]));
      setInviteSuccessNotice(`Invitation sent to ${userObj.name || email}!`);
      setTimeout(() => setInviteSuccessNotice(''), 3500);
    } catch (err) {
      console.error('Failed to send invitation:', err);
    } finally {
      setInvitingEmail(null);
    }
  };

  if (!isOpen) return null;

  return (
    <aside className="fixed inset-0 z-50 sm:static sm:inset-auto sm:z-40 w-full sm:w-80 md:w-96 sm:my-3 sm:mr-3 bg-[#1e1f20] border-0 sm:border border-white/10 rounded-none sm:rounded-3xl flex flex-col justify-between h-full sm:h-[calc(100%-1.5rem)] animate-fadeIn overflow-hidden shadow-2xl shrink-0 font-sans pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#18191a]">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-400" />
          <h3 className="font-bold text-sm text-white">
            Participants ({totalLiveCount})
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          title="Close participants"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Google Meet Add People Action (Only in Participants Tab) */}
      {onOpenAddPeople && (
        <div className="p-3 border-b border-white/10 bg-[#18191a]">
          <button
            type="button"
            onClick={onOpenAddPeople}
            className="w-full py-2.5 px-4 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-sm active:scale-98"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add people</span>
          </button>
        </div>
      )}

      {/* Participant Search Bar */}
      <div className="p-3 border-b border-white/10 bg-[#18191a]">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search joined participants or invite users..."
            className="w-full bg-[#121314] text-white text-xs rounded-xl pl-9 pr-8 py-2.5 border border-white/10 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 placeholder-slate-500 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 rounded-full hover:bg-white/10 transition cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/5 custom-scrollbar">
        {/* Invitation Success Toast Notice */}
        {inviteSuccessNotice && (
          <div className="m-3 p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-medium">{inviteSuccessNotice}</span>
          </div>
        )}

        {/* WAITING ROOM QUEUE SECTION */}
        {canModerate && filteredWaitingList.length > 0 && (
          <div className="p-3 bg-indigo-950/30 border-b border-indigo-900/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-indigo-400" />
                <span>Waiting Room ({filteredWaitingList.length})</span>
              </span>

              <button
                type="button"
                onClick={onAdmitAll}
                className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer"
              >
                Admit All
              </button>
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar">
              {filteredWaitingList.map((entry) => (
                <div
                  key={entry.socketId}
                  className="p-2 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar user={entry.user} size="sm" showStatus={false} />
                    <span className="text-xs font-semibold text-white truncate">
                      {entry.user?.name || 'Guest'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAdmit(entry.socketId)}
                      className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition cursor-pointer"
                    >
                      Admit
                    </button>
                    <button
                      type="button"
                      onClick={() => onReject(entry.socketId)}
                      className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-[11px] transition cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ACTIVE PARTICIPANTS LIST */}
        <div className="p-3 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1 pb-1">
            In Meeting ({matchedJoinedCount}{trimmedQuery ? ` of ${totalLiveCount}` : ''})
          </span>

          {/* Local User Tile */}
          {isLocalMatch && (
            <div className="p-2.5 rounded-2xl bg-slate-800/60 border border-slate-700/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar user={localUser} size="sm" showStatus={false} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                    <span>{localUser?.name || 'You'} (You)</span>
                    {isHost && (
                      <span className="bg-amber-500/90 text-slate-950 font-bold text-[9px] uppercase px-1.5 py-0.2 rounded flex items-center gap-0.5">
                        <Crown className="w-2.5 h-2.5" /> Host
                      </span>
                    )}
                    {isCoHost && (
                      <span className="bg-indigo-600 text-white font-bold text-[9px] uppercase px-1.5 py-0.2 rounded flex items-center gap-0.5">
                        <ShieldCheck className="w-2.5 h-2.5" /> Co-Host
                      </span>
                    )}
                  </p>
                  <span className="text-[10px] text-slate-400">Your Connection</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-slate-400 shrink-0">
                {isLocalHandRaised && (
                  <span title="Hand Raised" className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded-full">
                    <Hand className="w-3 h-3 fill-current" />
                    <span>#{handRaisedOrderMap.get('local') || 1}</span>
                  </span>
                )}
                {isLocalAudioMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-rose-500" title="Muted" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-400" title="Active" />
                )}
                {isLocalVideoMuted ? (
                  <VideoOff className="w-3.5 h-3.5 text-rose-500" title="Camera Off" />
                ) : (
                  <Video className="w-3.5 h-3.5 text-emerald-400" title="Camera On" />
                )}
              </div>
            </div>
          )}

          {/* Remote Attendees */}
          {filteredRemoteList.map((p) => {
            const u = p.user || {};
            const participantRole = (u.role || 'PARTICIPANT').toString().toLowerCase().replace(/[-_]/g, '');
            const isAttendeeHost = participantRole === 'host';
            const isAttendeeCoHost = participantRole === 'cohost';
            const menuOpen = activeMenuSocketId === p.socketId;

            return (
              <div
                key={p.socketId}
                className="p-2.5 rounded-2xl hover:bg-slate-800/40 transition flex items-center justify-between gap-3 relative"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar user={u} size="sm" showStatus={false} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                      <span>{u.name || 'Participant'}</span>
                      {isAttendeeHost && (
                        <span className="bg-amber-500/90 text-slate-950 font-bold text-[9px] uppercase px-1.5 py-0.2 rounded flex items-center gap-0.5">
                          <Crown className="w-2.5 h-2.5" /> Host
                        </span>
                      )}
                      {isAttendeeCoHost && (
                        <span className="bg-indigo-600 text-white font-bold text-[9px] uppercase px-1.5 py-0.2 rounded flex items-center gap-0.5">
                          <ShieldCheck className="w-2.5 h-2.5" /> Co-Host
                        </span>
                      )}
                    </p>
                    <span className="text-[10px] text-slate-400 truncate block">
                      {u.email || 'Participant'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-slate-400 shrink-0">
                  {u.isHandRaised && (
                    <span title="Hand Raised" className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded-full">
                      <Hand className="w-3 h-3 fill-current" />
                      <span>#{handRaisedOrderMap.get(p.socketId) || 1}</span>
                    </span>
                  )}

                  {!p.audioEnabled ? (
                    <MicOff className="w-3.5 h-3.5 text-rose-500" title="Muted" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-400" title="Active" />
                  )}

                  {!p.videoEnabled ? (
                    <VideoOff className="w-3.5 h-3.5 text-rose-500" title="Camera Off" />
                  ) : (
                    <Video className="w-3.5 h-3.5 text-emerald-400" title="Camera On" />
                  )}

                  {/* Host / Moderator 3-Dots Action Menu */}
                  {canModerate && !isAttendeeHost && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setActiveMenuSocketId(menuOpen ? null : p.socketId)}
                        className="p-1 rounded-lg hover:bg-slate-700/60 text-slate-400 hover:text-white transition cursor-pointer"
                        title="Participant options"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>

                      {menuOpen && (
                        <div className="absolute right-0 top-full mt-1 w-48 bg-[#1e1f20] border border-white/10 rounded-2xl shadow-2xl p-1.5 z-50 animate-fadeIn text-xs text-slate-200">
                          {/* Lower Hand */}
                          {u.isHandRaised && onLowerHand && (
                            <button
                              type="button"
                              onClick={() => {
                                onLowerHand(p.socketId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                            >
                              <Hand className="w-3.5 h-3.5 text-amber-400" />
                              <span>Lower Hand</span>
                            </button>
                          )}

                          {/* Mute Participant Audio */}
                          {p.audioEnabled && (
                            <button
                              type="button"
                              onClick={() => {
                                onMuteParticipant(p.socketId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                            >
                              <MicOff className="w-3.5 h-3.5 text-rose-400" />
                              <span>Mute Audio</span>
                            </button>
                          )}

                          {/* Stop Participant Video */}
                          {p.videoEnabled && (
                            <button
                              type="button"
                              onClick={() => {
                                onStopParticipantVideo(p.socketId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                            >
                              <VideoOff className="w-3.5 h-3.5 text-rose-400" />
                              <span>Stop Video</span>
                            </button>
                          )}

                          {/* Assign / Remove Co-Host */}
                          {isHost && (
                            <>
                              {!isAttendeeCoHost ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAssignCoHost(p.socketId);
                                    setActiveMenuSocketId(null);
                                  }}
                                  className="w-full text-left p-2 rounded-xl hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                                  <span>Make Co-Host</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRemoveCoHost(p.socketId);
                                    setActiveMenuSocketId(null);
                                  }}
                                  className="w-full text-left p-2 rounded-xl hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                                >
                                  <Shield className="w-3.5 h-3.5 text-slate-400" />
                                  <span>Remove Co-Host</span>
                                </button>
                              )}

                              {/* Transfer Meeting Host */}
                              {onTransferHost && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onTransferHost(p.socketId);
                                    setActiveMenuSocketId(null);
                                  }}
                                  className="w-full text-left p-2 rounded-xl hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                                >
                                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Make Host</span>
                                </button>
                              )}
                            </>
                          )}

                          {/* Remove / Kick from Meeting */}
                          {confirmRemoveTarget !== p.socketId ? (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveTarget(p.socketId)}
                              className="w-full text-left p-2 rounded-xl hover:bg-rose-950/60 text-rose-400 flex items-center gap-2 cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          ) : (
                            <div className="p-2 rounded-xl bg-rose-950/90 border border-rose-800 space-y-1.5 animate-fadeIn">
                              <p className="text-[10px] text-rose-300 font-semibold text-center truncate">
                                Remove {u.name || 'user'}?
                              </p>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRemoveParticipant(p.socketId);
                                    setConfirmRemoveTarget(null);
                                    setActiveMenuSocketId(null);
                                  }}
                                  className="flex-1 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                >
                                  Yes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveTarget(null)}
                                  className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* No matches notice */}
          {matchedJoinedCount === 0 && trimmedQuery && (
            <div className="p-4 text-center rounded-2xl bg-white/5 border border-white/5 my-1">
              <p className="text-xs text-slate-400 font-medium">No joined participants match "{searchQuery}"</p>
            </div>
          )}
        </div>

        {/* DIRECTORY SEARCH RESULTS - INVITE TO JOIN */}
        {trimmedQuery.length >= 2 && (
          <div className="p-3 space-y-2 bg-[#141517]">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 block">
                Available to Invite / Join ({directoryUsers.length})
              </span>
              {loadingDirectory && (
                <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
              )}
            </div>

            {loadingDirectory && directoryUsers.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
                <span>Searching user directory...</span>
              </div>
            ) : directoryUsers.length > 0 ? (
              <div className="space-y-1.5">
                {directoryUsers.map((u) => {
                  const isInvited = invitedEmails.has((u?.email || '').toLowerCase());
                  const isInviting = invitingEmail === u?.email;

                  return (
                    <div
                      key={u._id || u.firebaseUid || u.email}
                      className="p-2.5 rounded-2xl bg-[#1e1f20] hover:bg-[#28292a] border border-white/5 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar user={u} size="sm" showStatus={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{u.name || 'User'}</p>
                          <span className="text-[10px] text-slate-400 truncate block">{u.email}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleInviteUser(u)}
                        disabled={isInvited || isInviting}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 active:scale-95 ${
                          isInvited
                            ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                        }`}
                        title={isInvited ? 'Invitation sent' : 'Send meeting invitation'}
                      >
                        {isInviting ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Inviting...</span>
                          </>
                        ) : isInvited ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Invited</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3" />
                            <span>Invite</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              !loadingDirectory && (
                <div className="p-3 text-center rounded-xl bg-white/5 border border-white/5">
                  <p className="text-xs text-slate-400">No other registered users found for "{searchQuery}"</p>
                </div>
              )
            )}

            {/* If typed an email that's not already in directory list */}
            {isQueryValidEmail && !isEmailAlreadyInDirectory && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleInviteUser(searchQuery.trim())}
                  disabled={invitedEmails.has(trimmedQuery) || invitingEmail === trimmedQuery}
                  className="w-full py-2 px-3 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer active:scale-98"
                >
                  <Mail className="w-3.5 h-3.5 text-indigo-400" />
                  <span>
                    {invitedEmails.has(trimmedQuery)
                      ? `Invitation Sent to ${searchQuery}`
                      : `Invite "${searchQuery}" via Email`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="p-3 border-t border-slate-800 text-center text-[11px] text-slate-500 bg-slate-950/40">
        Active WebRTC Session • Host Moderation Enabled
      </div>
    </aside>
  );
};

export default InMeetingParticipantsDrawer;
