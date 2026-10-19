import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Share2,
  StopCircle,
  Hand,
  Smile,
  MessageSquare,
  Users,
  MoreVertical,
  PhoneOff,
  Copy,
  Check,
  Info,
} from 'lucide-react';

export const MeetingToolbar = ({
  isAudioMuted,
  isVideoMuted,
  isScreenSharing,
  isHandRaised,
  chatOpen,
  participantsOpen,
  participantsCount = 1,
  unreadMessagesCount = 0,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleHand,
  onSendReaction,
  onToggleChat,
  onToggleParticipants,
  onLeave,
  onCopyLink,
  copiedLink,
}) => {
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const reactionsRef = useRef(null);
  const moreRef = useRef(null);

  const emojiList = ['👍', '❤️', '😂', '👏', '😮', '🎉', '🙌'];

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (reactionsRef.current && !reactionsRef.current.contains(e.target)) {
        setReactionsOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <footer className="relative z-30 p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xl border-t border-slate-800/80 flex items-center justify-center">
      <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
        {/* Microphone Toggle */}
        <button
          type="button"
          onClick={onToggleAudio}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-2xl font-semibold text-xs transition cursor-pointer ${
            isAudioMuted
              ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/20'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isAudioMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        >
          {isAudioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span className="hidden sm:inline">{isAudioMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        {/* Camera Toggle */}
        <button
          type="button"
          onClick={onToggleVideo}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-2xl font-semibold text-xs transition cursor-pointer ${
            isVideoMuted
              ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/20'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isVideoMuted ? 'Turn on Camera' : 'Turn off Camera'}
        >
          {isVideoMuted ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
          <span className="hidden sm:inline">{isVideoMuted ? 'Start Video' : 'Stop Video'}</span>
        </button>

        {/* Screen Share Toggle */}
        <button
          type="button"
          onClick={onToggleScreenShare}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-2xl font-semibold text-xs transition cursor-pointer ${
            isScreenSharing
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/20'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isScreenSharing ? 'Stop Screen Sharing' : 'Share Screen'}
        >
          {isScreenSharing ? <StopCircle className="w-4 h-4 text-emerald-200" /> : <Share2 className="w-4 h-4" />}
          <span className="hidden sm:inline">{isScreenSharing ? 'Stop Sharing' : 'Share Screen'}</span>
        </button>

        {/* Raise Hand Toggle */}
        <button
          type="button"
          onClick={onToggleHand}
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-2xl font-semibold text-xs transition cursor-pointer ${
            isHandRaised
              ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/30'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isHandRaised ? 'Lower Hand' : 'Raise Hand'}
        >
          <Hand className="w-4 h-4" />
          <span className="hidden md:inline">{isHandRaised ? 'Hand Raised' : 'Raise Hand'}</span>
        </button>

        {/* Reactions Picker */}
        <div className="relative" ref={reactionsRef}>
          <button
            type="button"
            onClick={() => setReactionsOpen(!reactionsOpen)}
            className={`p-2.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
              reactionsOpen ? 'bg-indigo-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
            }`}
            title="Reactions"
          >
            <Smile className="w-4 h-4" />
          </button>

          {reactionsOpen && (
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700/80 rounded-2xl p-2 shadow-2xl flex items-center gap-1 z-50 animate-fadeIn">
              {emojiList.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSendReaction(emoji);
                    setReactionsOpen(false);
                  }}
                  className="w-8 h-8 rounded-xl hover:bg-slate-800 text-base flex items-center justify-center hover:scale-125 transition-transform cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Participants Toggle */}
        <button
          type="button"
          onClick={onToggleParticipants}
          className={`relative flex items-center gap-1.5 px-3 py-2.5 rounded-2xl font-semibold text-xs transition cursor-pointer ${
            participantsOpen ? 'bg-indigo-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title="Participants"
        >
          <Users className="w-4 h-4" />
          <span className="hidden md:inline">People</span>
          <span className="bg-slate-700 text-slate-200 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
            {participantsCount}
          </span>
        </button>

        {/* In-Meeting Chat Toggle */}
        <button
          type="button"
          onClick={onToggleChat}
          className={`relative flex items-center gap-1.5 px-3 py-2.5 rounded-2xl font-semibold text-xs transition cursor-pointer ${
            chatOpen ? 'bg-indigo-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title="Meeting Chat"
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden md:inline">Chat</span>
          {unreadMessagesCount > 0 && !chatOpen && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-indigo-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {unreadMessagesCount}
            </span>
          )}
        </button>

        {/* More Actions Dropdown */}
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreOpen(!moreOpen)}
            className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition cursor-pointer"
            title="More Options"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {moreOpen && (
            <div className="absolute bottom-full mb-3 right-0 w-48 bg-slate-900 border border-slate-800 rounded-2xl p-1.5 shadow-2xl z-50 text-xs space-y-1 animate-fadeIn">
              <button
                type="button"
                onClick={() => {
                  onCopyLink();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-2 transition cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Meeting Link</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Leave Meeting Button (Red) */}
        <button
          type="button"
          onClick={onLeave}
          className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-lg shadow-rose-600/30 transition hover:scale-105 active:scale-95 cursor-pointer ml-1 sm:ml-2"
          title="Leave Meeting"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Leave</span>
        </button>
      </div>
    </footer>
  );
};

export default MeetingToolbar;
