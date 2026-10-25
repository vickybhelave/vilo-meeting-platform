import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Share2,
  Hand,
  Smile,
  MessageSquare,
  Users,
  MoreVertical,
  PhoneOff,
  Copy,
  Check,
  Captions,
  ChevronUp,
  Sparkles,
  LayoutGrid,
  Volume2,
  VolumeX,
  Sliders,
  Circle,
  StopCircle,
  FileText,
  Grid,
  BarChart2,
} from 'lucide-react';

export const MeetingToolbar = ({
  isAudioMuted,
  isVideoMuted,
  isScreenSharing,
  isHandRaised,
  chatOpen,
  participantsOpen,
  pollsOpen = false,
  reactionsDrawerOpen = false,
  transcriptOpen = false,
  captionsEnabled = false,
  captionLanguage = 'en-US',
  onCaptionLanguageChange,
  participantsCount = 1,
  unreadMessagesCount = 0,
  unvotedActivePollsCount = 0,
  isRecording = false,
  recordingDuration = 0,
  callStartTime = null,
  isHost = false,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleHand,
  onSendReaction,
  onToggleReactionsDrawer,
  onToggleChat,
  onToggleParticipants,
  onTogglePolls,
  onToggleTranscript,
  onToggleCaptions,
  onOpenBreakoutRooms,
  onStartRecording,
  onStopRecording,
  onLeave,
  onCopyLink,
  copiedLink,
  onOpenSoundSettings,
  meetingId = '',
}) => {
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const reactionsRef = useRef(null);
  const moreRef = useRef(null);

  // Live Continuous Elapsed Meeting Timer
  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    const base = callStartTime || Date.now();
    return Math.max(0, Math.floor((Date.now() - base) / 1000));
  });

  useEffect(() => {
    const base = callStartTime || Date.now();
    // Sync immediately
    setElapsedSeconds(Math.max(0, Math.floor((Date.now() - base) / 1000)));

    const timer = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    }, 1000);

    return () => clearInterval(timer);
  }, [callStartTime]);

  const formatElapsedTime = (totalSecs) => {
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hrs > 0) {
      return `${hrs}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  };

  const emojiList = ['❤️', '😂', '😍', '👏', '🔥', '🎉', '👍', '😮'];

  const lastEmojiTapRef = useRef({ time: 0, emoji: null });
  const lastToolbarTapRef = useRef(0);
  const burstCooldownRef = useRef(0);

  const handleEmojiClick = (e, emoji) => {
    e.stopPropagation();
    const now = Date.now();
    const timeSinceLast = now - lastEmojiTapRef.current.time;

    // Detect double-tap on the same emoji within 380ms
    if (lastEmojiTapRef.current.emoji === emoji && timeSinceLast < 380) {
      if (now - burstCooldownRef.current > 400) {
        burstCooldownRef.current = now;
        if (onSendReaction) onSendReaction(emoji, true, 12);
        if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
      }
      lastEmojiTapRef.current = { time: 0, emoji: null };
    } else {
      // Single tap reaction
      lastEmojiTapRef.current = { time: now, emoji };
      if (onSendReaction) onSendReaction(emoji, false, 1);
      if (navigator.vibrate) navigator.vibrate(20);
    }
  };

  const handleEmojiDoubleClick = (e, emoji) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - burstCooldownRef.current > 400) {
      burstCooldownRef.current = now;
      if (onSendReaction) onSendReaction(emoji, true, 12);
      if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
    }
    lastEmojiTapRef.current = { time: 0, emoji: null };
  };

  const handleToolbarReactionButton = (e) => {
    const now = Date.now();
    const timeSinceLast = now - lastToolbarTapRef.current;

    // Detect double-tap on the toolbar reaction button itself
    if (timeSinceLast < 380) {
      if (now - burstCooldownRef.current > 400) {
        burstCooldownRef.current = now;
        if (onSendReaction) onSendReaction('❤️', true, 12);
        if (navigator.vibrate) navigator.vibrate([50, 40, 50]);
      }
      lastToolbarTapRef.current = 0;
      setReactionsOpen(false);
    } else {
      lastToolbarTapRef.current = now;
      setReactionsOpen((prev) => !prev);
    }
  };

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
    <footer className="relative z-30 px-3 sm:px-6 py-3 bg-[#1e1f20] border-t border-white/5 flex items-center justify-between gap-3">
      {/* Left Section: Live Meeting Elapsed Timer Only */}
      <div className="flex items-center min-w-0 select-none">
        <span className="text-sm sm:text-base font-semibold text-white/95 font-mono tracking-wider pl-1" title="Meeting duration">
          {formatElapsedTime(elapsedSeconds)}
        </span>
      </div>

      {/* Center Section: Google Meet Dock Bar */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-center">
        {/* 1. Microphone Toggle (Split pill with chevron) */}
        <div className="inline-flex items-center rounded-full overflow-hidden bg-[#28292a] p-0.5 shadow-sm">
          <button
            type="button"
            onClick={onToggleAudio}
            className={`p-2.5 sm:px-3 sm:py-2.5 rounded-full transition cursor-pointer ${
              isAudioMuted
                ? 'bg-[#ea4335] text-white shadow-md'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title={isAudioMuted ? 'Turn on microphone' : 'Turn off microphone'}
          >
            {isAudioMuted ? <MicOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>
          <button
            type="button"
            onClick={onOpenSoundSettings}
            className="px-1.5 py-2 text-slate-400 hover:text-white transition cursor-pointer"
            title="Audio & Sound settings"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 2. Camera Toggle (Split pill with chevron - Red when off) */}
        <div className="inline-flex items-center rounded-full overflow-hidden bg-[#28292a] p-0.5 shadow-sm relative">
          <button
            type="button"
            onClick={onToggleVideo}
            className={`relative p-2.5 sm:px-3 sm:py-2.5 rounded-full transition cursor-pointer ${
              isVideoMuted
                ? 'bg-[#ea4335] text-white shadow-md'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title={isVideoMuted ? 'Turn on camera' : 'Turn off camera'}
          >
            {isVideoMuted ? (
              <VideoOff className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            ) : (
              <Video className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            )}
          </button>
          <button
            type="button"
            className="px-1.5 py-2 text-slate-400 hover:text-white transition cursor-pointer"
            title="Video settings"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 3. Screen Share Toggle (Google Meet present now icon) */}
        <button
          type="button"
          onClick={onToggleScreenShare}
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
            isScreenSharing
              ? 'bg-[#a8c7fa] text-[#041e49] shadow-md font-bold'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title={isScreenSharing ? 'Stop presenting' : 'Present now'}
        >
          <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* 4. Emoji / Reactions Picker */}
        <div className="relative" ref={reactionsRef}>
          <button
            type="button"
            onClick={handleToolbarReactionButton}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (onSendReaction) onSendReaction('❤️', true, 12);
            }}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer active:scale-95 ${
              reactionsOpen || reactionsDrawerOpen
                ? 'bg-[#a8c7fa] text-[#041e49]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title="Send a reaction (Double-tap for burst ❤️)"
          >
            <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {reactionsOpen && (
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-[#202124]/95 backdrop-blur-xl border border-white/10 rounded-full px-2.5 sm:px-3 py-1.5 shadow-2xl flex items-center gap-1 sm:gap-1.5 z-50 animate-fadeIn">
              {emojiList.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => handleEmojiClick(e, emoji)}
                  onDoubleClick={(e) => handleEmojiDoubleClick(e, emoji)}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full hover:bg-white/10 active:scale-90 text-lg sm:text-xl flex items-center justify-center hover:scale-125 transition-transform duration-150 cursor-pointer"
                  title={`${emoji} (Double-tap for burst!)`}
                >
                  <span className="select-none pointer-events-none">{emoji}</span>
                </button>
              ))}

              <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

              {/* Quick Burst Action */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSendReaction) onSendReaction('🔥', true, 12);
                  setReactionsOpen(false);
                }}
                className="px-2 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-1 border border-amber-500/30 hover:scale-105 active:scale-95 transition cursor-pointer"
                title="Send celebration burst (12 emojis)!"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Burst</span>
              </button>
            </div>
          )}
        </div>

        {/* 5. Closed Captions (CC) Movie Subtitles Toggle */}
        {(onToggleCaptions || onToggleTranscript) && (
          <button
            type="button"
            onClick={onToggleCaptions || onToggleTranscript}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer relative ${
              captionsEnabled
                ? 'bg-[#a8c7fa] text-[#041e49] shadow-md ring-2 ring-blue-300'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title={captionsEnabled ? 'Turn off live subtitles' : 'Turn on live subtitles'}
          >
            <Captions className="w-4 h-4 sm:w-5 sm:h-5" />
            {captionsEnabled && (
              <span className="absolute -top-1 -right-1 text-[9px] font-bold bg-indigo-600 text-white px-1 rounded-full leading-tight border border-[#1e1f20]">
                {captionLanguage === 'hi-IN' ? 'HI' : 'EN'}
              </span>
            )}
          </button>
        )}

        {/* 6. Raise Hand Toggle (Google Meet blue pill when raised) */}
        <button
          type="button"
          onClick={onToggleHand}
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
            isHandRaised
              ? 'bg-[#a8c7fa] text-[#041e49] shadow-md ring-2 ring-blue-300'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title={isHandRaised ? 'Lower hand' : 'Raise hand'}
        >
          <Hand className={`w-4 h-4 sm:w-5 sm:h-5 ${isHandRaised ? 'fill-[#041e49]' : ''}`} />
        </button>

        {/* 7. Sound Settings Button */}
        <button
          type="button"
          onClick={onOpenSoundSettings}
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#3c4043] hover:bg-[#4a4e52] text-white flex items-center justify-center transition cursor-pointer"
          title="Meeting sound settings"
        >
          <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* 8. More Options (Three vertical dots) */}
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreOpen(!moreOpen)}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#3c4043] hover:bg-[#4a4e52] text-white flex items-center justify-center transition cursor-pointer"
            title="More options"
          >
            <MoreVertical className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {moreOpen && (
            <div className="absolute bottom-full mb-3 right-0 w-60 bg-[#28292a] border border-white/10 rounded-2xl p-1.5 shadow-2xl z-50 text-xs space-y-1 animate-fadeIn">
              {/* Host Breakout Rooms Action */}
              {isHost && onOpenBreakoutRooms && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenBreakoutRooms();
                    setMoreOpen(false);
                  }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                >
                  <Grid className="w-4 h-4 text-purple-400" />
                  <span>Breakout rooms</span>
                </button>
              )}

              {/* Recording Controls */}
              {onStartRecording && onStopRecording && (
                <button
                  type="button"
                  onClick={() => {
                    if (isRecording) {
                      onStopRecording();
                    } else {
                      onStartRecording();
                    }
                    setMoreOpen(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 transition cursor-pointer ${
                    isRecording ? 'text-rose-400 hover:text-rose-300 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <StopCircle className="w-4 h-4 text-rose-500 animate-pulse" />
                      <span>Stop recording ({Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, '0')})</span>
                    </>
                  ) : (
                    <>
                      <Circle className="w-4 h-4 text-rose-400 fill-rose-400/30" />
                      <span>Record meeting</span>
                    </>
                  )}
                </button>
              )}

              {/* Transcripts Drawer */}
              {onToggleTranscript && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleTranscript();
                    setMoreOpen(false);
                  }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-sky-400" />
                  <span>Meeting transcript & AI summary</span>
                </button>
              )}

              {/* Live Polls Option in More Menu */}
              {onTogglePolls && (
                <button
                  type="button"
                  onClick={() => {
                    onTogglePolls();
                    setMoreOpen(false);
                  }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-between transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <BarChart2 className="w-4 h-4 text-emerald-400" />
                    <span>Activities & Live Polls</span>
                  </div>
                  {unvotedActivePollsCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onOpenSoundSettings?.();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                <Sliders className="w-4 h-4 text-indigo-400" />
                <span>Meeting sound settings</span>
              </button>

              {/* Live Subtitle Language Selection in More Menu */}
              {onCaptionLanguageChange && (
                <div className="pt-2 mt-1 border-t border-white/10 px-2.5 pb-1">
                  <div className="flex items-center justify-between text-slate-400 mb-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                      <Captions className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Subtitle Language</span>
                    </span>
                    <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                      {captionLanguage === 'hi-IN' ? 'Hindi' : 'English (US)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCaptionLanguageChange('en-US')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center justify-center gap-1 ${
                        captionLanguage === 'en-US'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      <span>English (US)</span>
                      {captionLanguage === 'en-US' && <Check className="w-3 h-3 text-white ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onCaptionLanguageChange('hi-IN')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center justify-center gap-1 ${
                        captionLanguage === 'hi-IN'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      <span>हिन्दी (Hindi)</span>
                      {captionLanguage === 'hi-IN' && <Check className="w-3 h-3 text-white ml-0.5" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onCopyLink();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>Meeting link copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy meeting link</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* 8. End Call Button (Google Meet Red Oval) */}
        <button
          type="button"
          onClick={onLeave}
          className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-[#ea4335] hover:bg-[#d93025] text-white font-bold transition hover:scale-105 active:scale-95 shadow-md flex items-center justify-center cursor-pointer ml-1"
          title="Leave call"
        >
          <PhoneOff className="w-5 h-5 fill-current" />
        </button>
      </div>

      {/* Right Section: Polls, Chat & People Toggle Buttons */}
      <div className="flex items-center gap-2">
        {/* Live Polls Toggle Button */}
        {onTogglePolls && (
          <button
            type="button"
            onClick={onTogglePolls}
            className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
              pollsOpen
                ? 'bg-[#a8c7fa] text-[#041e49]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title="Live polls"
          >
            <BarChart2 className="w-4 h-4 sm:w-5 sm:h-5" />
            {unvotedActivePollsCount > 0 && !pollsOpen && (
              <span className="absolute -top-0.5 -right-0.5 px-1 min-w-4 h-4 bg-emerald-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-md animate-bounce">
                {unvotedActivePollsCount}
              </span>
            )}
          </button>
        )}
        {/* Chat Toggle Button */}
        <button
          type="button"
          onClick={onToggleChat}
          className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
            chatOpen
              ? 'bg-[#a8c7fa] text-[#041e49]'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title="In-call messages"
        >
          <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
          {unreadMessagesCount > 0 && !chatOpen && (
            <span className="absolute top-0 right-0 w-4 h-4 bg-blue-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {unreadMessagesCount}
            </span>
          )}
        </button>

        {/* People / Participants Toggle Button */}
        <button
          type="button"
          onClick={onToggleParticipants}
          className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
            participantsOpen
              ? 'bg-[#a8c7fa] text-[#041e49]'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title="People"
        >
          <LayoutGrid className="w-4 h-4 sm:w-5 sm:h-5" />
          {participantsCount > 1 && (
            <span className="absolute top-0 right-0 px-1 text-[9px] font-bold bg-[#1e1f20] text-slate-300 rounded-full border border-slate-700">
              {participantsCount}
            </span>
          )}
        </button>
      </div>
    </footer>
  );
};

export default MeetingToolbar;
