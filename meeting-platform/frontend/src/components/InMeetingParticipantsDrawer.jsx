import React, { useState } from 'react';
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
  ShieldAlert,
  Lock,
  Unlock,
  Check,
  UserCheck,
  Share2,
  PhoneOff,
  Grid,
  MessageSquare,
  MessageSquareOff,
} from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';

export const InMeetingParticipantsDrawer = ({
  isOpen,
  onClose,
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
}) => {
  const [activeMenuSocketId, setActiveMenuSocketId] = useState(null);
  const [confirmEndAll, setConfirmEndAll] = useState(false);
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState(null);

  if (!isOpen) return null;

  const isHost = role === 'HOST' || role === 'host';
  const isCoHost = role === 'CO_HOST' || role === 'co-host';
  const canModerate = isHost || isCoHost;

  const remoteList = Array.from(remoteParticipants.values());
  const totalLiveCount = 1 + remoteList.length;

  return (
    <aside className="w-80 sm:w-96 my-2 sm:my-3 mr-2 sm:mr-3 bg-[#1e1f20] border border-white/10 rounded-3xl flex flex-col justify-between h-[calc(100%-1rem)] sm:h-[calc(100%-1.5rem)] z-40 animate-fadeIn overflow-hidden shadow-2xl shrink-0">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-400" />
          <h3 className="font-bold text-sm text-white">
            Participants ({totalLiveCount})
          </h3>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
        {/* Host Meeting Security & Moderation Controls Banner */}
        {canModerate && (
          <div className="p-3 bg-slate-950/60 space-y-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
              Host Controls & Security
            </span>

            <div className="grid grid-cols-2 gap-2">
              {/* Meeting Lock */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onLockMeeting(!isMeetingLocked)}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                    isMeetingLocked
                      ? 'bg-amber-600/20 text-amber-300 border border-amber-600/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  {isMeetingLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>{isMeetingLocked ? 'Unlock Meeting' : 'Lock Meeting'}</span>
                </button>
              )}

              {/* Screen Sharing Permission */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onToggleScreenSharePermission(!screenShareAllowed)}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                    !screenShareAllowed
                      ? 'bg-rose-600/20 text-rose-300 border border-rose-600/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{screenShareAllowed ? 'Screen: ON' : 'Screen: OFF'}</span>
                </button>
              )}

              {/* Chat Permission (Host only) */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onToggleChatPermission?.(!chatAllowed)}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                    !chatAllowed
                      ? 'bg-amber-600/20 text-amber-300 border border-amber-600/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                  title={chatAllowed ? 'Click to disable chat for participants' : 'Click to enable chat for everyone'}
                >
                  {chatAllowed ? <MessageSquare className="w-3.5 h-3.5" /> : <MessageSquareOff className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{chatAllowed ? 'Chat: ON' : 'Chat: Host Only'}</span>
                </button>
              )}

              {/* Waiting Room Toggle (Host only) */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onToggleWaitingRoom?.(!waitingRoomEnabled)}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                    waitingRoomEnabled
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-600/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{waitingRoomEnabled ? 'Wait Room: ON' : 'Wait Room: OFF'}</span>
                </button>
              )}

              {/* Breakout Rooms Button (Host only) */}
              {isHost && onOpenBreakoutRooms && (
                <button
                  type="button"
                  onClick={onOpenBreakoutRooms}
                  className="p-2 rounded-xl text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-600/40 flex items-center gap-2 transition cursor-pointer"
                >
                  <Grid className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Breakout Rooms</span>
                </button>
              )}

              {/* Mute All */}
              <button
                type="button"
                onClick={onMuteAll}
                className="p-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-2 transition cursor-pointer"
              >
                <MicOff className="w-3.5 h-3.5 text-rose-400" />
                <span>Mute All</span>
              </button>

              {/* End Meeting for All (Host only) */}
              {isHost && (
                <div className="col-span-2 sm:col-span-1">
                  {!confirmEndAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmEndAll(true)}
                      className="w-full p-2 rounded-xl text-xs font-semibold bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-800 flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <PhoneOff className="w-3.5 h-3.5 text-rose-500" />
                      <span>End for All</span>
                    </button>
                  ) : (
                    <div className="p-2 rounded-xl bg-rose-950/90 border border-rose-700 space-y-1.5 animate-fadeIn">
                      <p className="text-[11px] text-rose-300 font-semibold text-center">End for everyone?</p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmEndAll(false);
                            onEndMeetingForAll();
                          }}
                          className="flex-1 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                        >
                          Yes, End
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmEndAll(false)}
                          className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* WAITING ROOM QUEUE SECTION */}
        {canModerate && waitingParticipants.length > 0 && (
          <div className="p-3 bg-indigo-950/30 border-b border-indigo-900/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-indigo-400" />
                <span>Waiting Room ({waitingParticipants.length})</span>
              </span>

              <button
                type="button"
                onClick={onAdmitAll}
                className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer"
              >
                Admit All
              </button>
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {waitingParticipants.map((entry) => (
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
            In Meeting ({totalLiveCount})
          </span>

          {/* Local User Tile */}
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

          {/* Remote Attendees */}
          {remoteList.map((p) => {
            const u = p.user || {};
            const participantRole = u.role || 'PARTICIPANT';
            const isAttendeeHost = participantRole === 'HOST' || participantRole === 'host';
            const isAttendeeCoHost = participantRole === 'CO_HOST' || participantRole === 'co-host';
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
                    <span className="text-[10px] text-slate-400 truncate">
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

                  {/* Moderation Controls for Host & Co-Host */}
                  {canModerate && !isAttendeeHost && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMenuSocketId(menuOpen ? null : p.socketId)
                        }
                        className="p-1 hover:text-white rounded-md hover:bg-slate-800 transition cursor-pointer"
                        title="Moderation options"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>

                      {menuOpen && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-slate-900 border border-slate-700/80 rounded-2xl p-1.5 shadow-2xl z-50 text-xs space-y-1 animate-fadeIn">
                          {/* Mute participant */}
                          {p.audioEnabled && (
                            <button
                              type="button"
                              onClick={() => {
                                onMuteParticipant(p.socketId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-2 cursor-pointer"
                            >
                              <MicOff className="w-3.5 h-3.5 text-rose-400" />
                              <span>Mute</span>
                            </button>
                          )}

                          {/* Lower hand if raised */}
                          {u.isHandRaised && (
                            <button
                              type="button"
                              onClick={() => {
                                onLowerHand(p.socketId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-2 cursor-pointer"
                            >
                              <Hand className="w-3.5 h-3.5 text-amber-400" />
                              <span>Lower Hand</span>
                            </button>
                          )}

                          {/* Make / Remove Co-Host (HOST ONLY) */}
                          {isHost && !isAttendeeCoHost && (
                            <button
                              type="button"
                              onClick={() => {
                                onAssignCoHost(p.socketId, u.userId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-2 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                              <span>Make Co-Host</span>
                            </button>
                          )}

                          {/* Transfer Host (HOST ONLY) */}
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => {
                                onTransferHost?.(p.socketId, u.userId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-slate-800 text-amber-300 hover:text-white flex items-center gap-2 cursor-pointer"
                            >
                              <Crown className="w-3.5 h-3.5 text-amber-400" />
                              <span>Make Host</span>
                            </button>
                          )}

                          {isHost && isAttendeeCoHost && (
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveCoHost(p.socketId, u.userId);
                                setActiveMenuSocketId(null);
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-2 cursor-pointer"
                            >
                              <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
                              <span>Remove Co-Host</span>
                            </button>
                          )}

                          {/* Remove from meeting */}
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
        </div>
      </div>

      <div className="p-3 border-t border-slate-800 text-center text-[11px] text-slate-500 bg-slate-950/40">
        Active WebRTC Session • Host Moderation Enabled
      </div>
    </aside>
  );
};

export default InMeetingParticipantsDrawer;
