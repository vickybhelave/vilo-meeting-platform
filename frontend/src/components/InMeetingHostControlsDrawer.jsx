import React, { useState } from 'react';
import {
  X,
  LayoutGrid,
  Lock,
  Unlock,
  Share2,
  MessageSquare,
  MessageSquareOff,
  Shield,
  Grid,
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Check,
  Copy,
  Info,
  ShieldCheck,
} from 'lucide-react';

export const InMeetingHostControlsDrawer = ({
  isOpen,
  onClose,
  isHost = false,
  canModerate = false,
  meetingCode = '',
  isMeetingLocked = false,
  onLockMeeting,
  screenShareAllowed = true,
  onToggleScreenSharePermission,
  chatAllowed = true,
  onToggleChatPermission,
  waitingRoomEnabled = false,
  onToggleWaitingRoom,
  onOpenBreakoutRooms,
  isAudioLockedByHost = false,
  onMuteAll,
  onAllowUnmute,
  isVideoLockedByHost = false,
  onStopAllCameras,
  onAllowCamera,
  onEndMeetingForAll,
}) => {
  const [confirmEndAll, setConfirmEndAll] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const handleCopyCode = () => {
    if (!meetingCode) return;
    navigator.clipboard?.writeText(meetingCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <aside className="fixed inset-0 z-50 sm:static sm:inset-auto sm:z-40 w-full sm:w-80 md:w-96 sm:my-3 sm:mr-3 bg-[#1e1f20] border-0 sm:border border-white/10 rounded-none sm:rounded-3xl flex flex-col justify-between h-full sm:h-[calc(100%-1.5rem)] animate-fadeIn overflow-hidden shadow-2xl shrink-0 font-sans pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#18191a]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-white tracking-tight flex items-center gap-1.5">
              <span>Host Controls & Security</span>
            </h3>
            <p className="text-[11px] text-slate-400">Meeting management & safety</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          title="Close host controls"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Content Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/5 custom-scrollbar">
        {!canModerate ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mx-auto flex items-center justify-center">
              <Shield className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-white">Host Controls Restricted</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Only the meeting host or designated co-hosts can modify meeting security, audio/video locks, and collaboration permissions.
            </p>
          </div>
        ) : (
          <div className="p-3.5 space-y-3.5">
            {/* Section Banner Title */}
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                HOST CONTROLS & SECURITY
              </span>
              <span className="text-[10px] font-semibold text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                {isHost ? 'Host' : 'Co-Host'}
              </span>
            </div>

            {/* 8-Control Grid Matching First Screenshot */}
            <div className="grid grid-cols-2 gap-2">
              {/* 1. Meeting Lock */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onLockMeeting && onLockMeeting(!isMeetingLocked)}
                  className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer active:scale-98 ${
                    isMeetingLocked
                      ? 'bg-amber-600/20 text-amber-300 border border-amber-600/50 shadow-sm'
                      : 'bg-[#28292a] hover:bg-[#333538] text-slate-300 border border-white/5'
                  }`}
                  title={isMeetingLocked ? 'Click to unlock meeting' : 'Click to lock meeting from new participants'}
                >
                  {isMeetingLocked ? (
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span className="truncate">{isMeetingLocked ? 'Unlock Meeting' : 'Lock Meeting'}</span>
                </button>
              )}

              {/* 2. Screen Sharing Permission */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onToggleScreenSharePermission && onToggleScreenSharePermission(!screenShareAllowed)}
                  className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer active:scale-98 ${
                    !screenShareAllowed
                      ? 'bg-rose-600/20 text-rose-300 border border-rose-600/50 shadow-sm'
                      : 'bg-[#28292a] hover:bg-[#333538] text-slate-300 border border-white/5'
                  }`}
                  title={screenShareAllowed ? 'Click to restrict screen sharing to host only' : 'Click to allow everyone to share screen'}
                >
                  <Share2 className={`w-3.5 h-3.5 shrink-0 ${!screenShareAllowed ? 'text-rose-400' : 'text-slate-400'}`} />
                  <span className="truncate">{screenShareAllowed ? 'Screen: ON' : 'Screen: OFF'}</span>
                </button>
              )}

              {/* 3. Chat Permission */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onToggleChatPermission && onToggleChatPermission(!chatAllowed)}
                  className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer active:scale-98 ${
                    !chatAllowed
                      ? 'bg-amber-600/20 text-amber-300 border border-amber-600/50 shadow-sm'
                      : 'bg-[#28292a] hover:bg-[#333538] text-slate-300 border border-white/5'
                  }`}
                  title={chatAllowed ? 'Click to disable chat for participants' : 'Click to enable chat for everyone'}
                >
                  {chatAllowed ? (
                    <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ) : (
                    <MessageSquareOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                  <span className="truncate">{chatAllowed ? 'Chat: ON' : 'Chat: Host Only'}</span>
                </button>
              )}

              {/* 4. Waiting Room Toggle */}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onToggleWaitingRoom && onToggleWaitingRoom(!waitingRoomEnabled)}
                  className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer active:scale-98 ${
                    waitingRoomEnabled
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-600/50 shadow-sm'
                      : 'bg-[#28292a] hover:bg-[#333538] text-slate-300 border border-white/5'
                  }`}
                  title={waitingRoomEnabled ? 'Waiting room is ON: Host must admit attendees' : 'Waiting room is OFF: Attendees join directly'}
                >
                  <Shield className={`w-3.5 h-3.5 shrink-0 ${waitingRoomEnabled ? 'text-indigo-400' : 'text-slate-400'}`} />
                  <span className="truncate">{waitingRoomEnabled ? 'Wait Room: ON' : 'Wait Room: OFF'}</span>
                </button>
              )}

              {/* 5. Breakout Rooms Button */}
              {isHost && onOpenBreakoutRooms && (
                <button
                  type="button"
                  onClick={onOpenBreakoutRooms}
                  className="p-2.5 rounded-xl text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-600/40 flex items-center gap-2 transition cursor-pointer active:scale-98 shadow-sm"
                  title="Configure & manage breakout rooms"
                >
                  <Grid className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="truncate">Breakout Rooms</span>
                </button>
              )}

              {/* 6. Mute All / Allow Unmute Toggle */}
              {isAudioLockedByHost ? (
                <button
                  type="button"
                  onClick={onAllowUnmute}
                  className="p-2.5 rounded-xl text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-600/40 flex items-center gap-2 transition cursor-pointer active:scale-98 shadow-sm"
                  title="Allow participants to unmute their microphones"
                >
                  <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Allow Unmute</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onMuteAll}
                  className="p-2.5 rounded-xl text-xs font-semibold bg-[#28292a] hover:bg-[#333538] text-slate-300 border border-white/5 flex items-center gap-2 transition cursor-pointer active:scale-98"
                  title="Mute all participants (host stays active)"
                >
                  <MicOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="truncate">Mute All</span>
                </button>
              )}

              {/* 7. Stop All Cameras / Allow Cameras Toggle */}
              {isVideoLockedByHost ? (
                <button
                  type="button"
                  onClick={onAllowCamera}
                  className="p-2.5 rounded-xl text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-600/40 flex items-center gap-2 transition cursor-pointer active:scale-98 shadow-sm"
                  title="Allow participants to turn on their cameras"
                >
                  <Video className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Allow Cameras</span>
                </button>
              ) : (
                onStopAllCameras && (
                  <button
                    type="button"
                    onClick={onStopAllCameras}
                    className="p-2.5 rounded-xl text-xs font-semibold bg-[#28292a] hover:bg-[#333538] text-slate-300 border border-white/5 flex items-center gap-2 transition cursor-pointer active:scale-98"
                    title="Stop all participant cameras (host stays on)"
                  >
                    <VideoOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">Stop Cameras</span>
                  </button>
                )
              )}

              {/* 8. End Meeting for All */}
              {isHost && onEndMeetingForAll && (
                <div className="col-span-2 sm:col-span-1">
                  {!confirmEndAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmEndAll(true)}
                      className="w-full p-2.5 rounded-xl text-xs font-semibold bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-800 flex items-center justify-center gap-2 transition cursor-pointer active:scale-98 shadow-sm"
                      title="End meeting for all participants"
                    >
                      <PhoneOff className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span className="truncate">End for All</span>
                    </button>
                  ) : (
                    <div className="p-2 rounded-xl bg-rose-950/90 border border-rose-700 space-y-1.5 animate-fadeIn">
                      <p className="text-[11px] text-rose-300 font-semibold text-center">End for everyone?</p>
                      <div className="flex items-center gap-1.5">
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

            {/* Participant Permission Status Summary */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                Participant Permissions
              </span>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between p-2 rounded-xl bg-white/5 text-slate-300">
                  <div className="flex items-center gap-2">
                    <Share2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>Share their screen</span>
                  </div>
                  <span className={`text-[11px] font-semibold ${screenShareAllowed ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {screenShareAllowed ? 'Allowed' : 'Blocked'}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-white/5 text-slate-300">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                    <span>Send chat messages</span>
                  </div>
                  <span className={`text-[11px] font-semibold ${chatAllowed ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {chatAllowed ? 'Everyone' : 'Host Only'}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-white/5 text-slate-300">
                  <div className="flex items-center gap-2">
                    <Mic className="w-3.5 h-3.5 text-slate-400" />
                    <span>Turn on microphone</span>
                  </div>
                  <span className={`text-[11px] font-semibold ${!isAudioLockedByHost ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {!isAudioLockedByHost ? 'Allowed' : 'Locked'}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-white/5 text-slate-300">
                  <div className="flex items-center gap-2">
                    <Video className="w-3.5 h-3.5 text-slate-400" />
                    <span>Turn on camera</span>
                  </div>
                  <span className={`text-[11px] font-semibold ${!isVideoLockedByHost ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {!isVideoLockedByHost ? 'Allowed' : 'Locked'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Meeting Code Info Card */}
            {meetingCode && (
              <div className="p-3 rounded-2xl bg-indigo-950/30 border border-indigo-900/40 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-indigo-300 font-semibold uppercase block">Meeting Code</span>
                  <span className="text-xs font-mono font-bold text-white tracking-wide truncate block">{meetingCode}</span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/30 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                  title="Copy meeting code"
                >
                  {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="px-4 py-2.5 border-t border-white/5 bg-[#141517] flex items-center justify-between text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
          <span>Host Security Controls</span>
        </div>
        <span>Vilo Platform</span>
      </div>
    </aside>
  );
};

export default InMeetingHostControlsDrawer;
