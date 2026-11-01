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
  Languages,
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
  isAudioLockedByHost = false,
  isVideoLockedByHost = false,
  isScreenSharing,
  isHandRaised,
  chatOpen,
  participantsOpen,
  hostControlsOpen = false,
  pollsOpen = false,
  reactionsDrawerOpen = false,
  transcriptOpen = false,
  captionsEnabled = false,
  captionLanguage = 'en-IN',
  onCaptionLanguageChange,
  liveTranslationEnabled = false,
  onToggleLiveTranslation,
  translationTargetLang = 'hi',
  participantsCount = 1,
  unreadMessagesCount = 0,
  unvotedActivePollsCount = 0,
  isRecording = false,
  recordingDuration = 0,
  callStartTime = null,
  isHost = false,
  canModerate = false,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleHand,
  onSendReaction,
  onToggleReactionsDrawer,
  onToggleChat,
  onToggleParticipants,
  onToggleHostControls,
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
  onOpenVisualEffects,
  hasActiveEffect = false,
  meetingId = '',
}) => {
  const [reactionsOpen, setReactionsOpen] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const reactionsRef = useRef(null);
  const moreRef = useRef(null);
  const cameraMenuRef = useRef(null);

  const getCaptionLangBadge = (lang) => {
    if (lang === 'hi-IN') return 'HI';
    if (lang === 'mr-IN') return 'MR';
    if (lang === 'en-IN') return 'IN';
    return 'US';
  };

  const getCaptionLangLabel = (lang) => {
    if (lang === 'en-IN') return 'English (India)';
    if (lang === 'hi-IN') return 'Hinglish (Hindi)';
    if (lang === 'mr-IN') return 'Marathi (मराठी)';
    if (lang === 'en-US') return 'English (US)';
    return 'English (India)';
  };

  // Live Continuous Elapsed Meeting Timer (Starts from 00:00 on every join/rejoin)
  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    return callStartTime ? Math.max(0, Math.floor((Date.now() - callStartTime) / 1000)) : 0;
  });

  useEffect(() => {
    if (!callStartTime) {
      setElapsedSeconds(0);
      return;
    }
    // Sync immediately to 0 when fresh callStartTime is set
    setElapsedSeconds(Math.max(0, Math.floor((Date.now() - callStartTime) / 1000)));

    const timer = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - callStartTime) / 1000)));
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

  const emojiList = ['❤️', '😂', '😍', '👏', '🔥', '🎉', '👍', '😮', '🤔'];

  const lastEmojiTapRef = useRef({ time: 0, emoji: null });
  const lastToolbarTapRef = useRef(0);
  const burstCooldownRef = useRef(0);

  const handleEmojiClick = (e, emoji) => {
    e.stopPropagation();
    if (onSendReaction) onSendReaction(emoji, false, 1);
    if (navigator.vibrate) navigator.vibrate(20);
  };

  const handleEmojiDoubleClick = (e, emoji) => {
    e.stopPropagation();
    // Double tap burst completely disabled per user requirement - only send single reaction
    if (onSendReaction) onSendReaction(emoji, false, 1);
  };

  const handleToolbarReactionButton = (e) => {
    e.stopPropagation();
    // Toggle reaction picker open/close
    setReactionsOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      // Reactions bar stays open permanently unless user manually toggles it off via the smile button
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
      if (cameraMenuRef.current && !cameraMenuRef.current.contains(e.target)) {
        setCameraMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <footer className="relative z-30 px-2 sm:px-6 py-2 sm:py-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] bg-[#1e1f20] border-t border-white/5 flex items-center justify-between gap-1.5 sm:gap-3 select-none">
      {/* ======================================================== */}
      {/* MOBILE-ONLY DOCK (Screens < 640px)                       */}
      {/* Guaranteed non-scrolling, touch-friendly min-44px targets */}
      {/* ======================================================== */}
      <div className="flex sm:hidden w-full items-center justify-around gap-1 px-0.5">
        {/* 1. Microphone */}
        <button
          type="button"
          onClick={onToggleAudio}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 ${
            isAudioMuted
              ? 'bg-[#ea4335] text-white shadow-md'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title={
            isAudioLockedByHost && !isHost
              ? 'Microphone locked by host'
              : isAudioMuted
              ? 'Turn on microphone'
              : 'Turn off microphone'
          }
        >
          {isAudioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {/* 2. Camera */}
        <button
          type="button"
          onClick={onToggleVideo}
          className={`relative w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 ${
            isVideoMuted
              ? 'bg-[#ea4335] text-white shadow-md'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title={
            isVideoLockedByHost && !isHost
              ? 'Camera locked by host'
              : isVideoMuted
              ? 'Turn on camera'
              : 'Turn off camera'
          }
        >
          {isVideoMuted ? <VideoOff className="w-5 h-5 text-white" /> : <Video className="w-5 h-5 text-white" />}
          {hasActiveEffect && !isVideoMuted && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-amber-400 rounded-full ring-2 ring-[#28292a]" />
          )}
        </button>

        {/* 3. Hand Raise */}
        <button
          type="button"
          onClick={onToggleHand}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 ${
            isHandRaised
              ? 'bg-[#a8c7fa] text-[#041e49] shadow-md ring-2 ring-blue-300'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title={isHandRaised ? 'Lower hand' : 'Raise hand'}
        >
          <Hand className={`w-5 h-5 ${isHandRaised ? 'fill-[#041e49]' : ''}`} />
        </button>

        {/* 4. Emoji Reactions Picker Toggle */}
        <button
          type="button"
          onClick={handleToolbarReactionButton}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 ${
            reactionsOpen
              ? 'bg-[#a8c7fa] text-[#041e49]'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title="Send a reaction"
        >
          <Smile className="w-5 h-5" />
        </button>

        {/* 5. In-Call Chat */}
        <button
          type="button"
          onClick={onToggleChat}
          className={`relative w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 ${
            chatOpen
              ? 'bg-[#a8c7fa] text-[#041e49]'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title="In-call messages"
        >
          <MessageSquare className="w-5 h-5" />
          {unreadMessagesCount > 0 && !chatOpen && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-blue-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-md">
              {unreadMessagesCount}
            </span>
          )}
        </button>

        {/* 6. More Options Menu */}
        <button
          type="button"
          onClick={() => setMoreOpen(!moreOpen)}
          className={`relative w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 ${
            moreOpen
              ? 'bg-[#a8c7fa] text-[#041e49]'
              : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
          }`}
          title="More options"
        >
          <MoreVertical className="w-5 h-5" />
          {unvotedActivePollsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-emerald-400 rounded-full ring-2 ring-[#28292a] animate-pulse" />
          )}
        </button>

        {/* 7. End Call */}
        <button
          type="button"
          onClick={onLeave}
          className="w-12 h-11 rounded-full bg-[#ea4335] hover:bg-[#d93025] text-white flex items-center justify-center transition active:scale-95 shadow-md cursor-pointer shrink-0"
          title="Leave call"
        >
          <PhoneOff className="w-5 h-5 fill-current" />
        </button>
      </div>

      {/* Mobile Floating Reactions Bar */}
      {reactionsOpen && (
        <div className="sm:hidden fixed bottom-20 left-3 right-3 max-w-sm mx-auto z-50 bg-[#202124]/95 backdrop-blur-xl border border-white/10 rounded-full px-2 py-2 shadow-2xl flex items-center justify-around animate-fadeIn">
          {emojiList.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={(e) => handleEmojiClick(e, emoji)}
              className="w-8 h-8 rounded-full hover:bg-white/10 active:scale-90 text-xl flex items-center justify-center hover:scale-125 transition-transform duration-150 cursor-pointer"
              title={emoji}
            >
              <span className="select-none pointer-events-none">{emoji}</span>
            </button>
          ))}
        </div>
      )}

      {/* Mobile More Options Bottom Sheet */}
      {moreOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center animate-fadeIn"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-[#1e1f20] border-t border-white/10 rounded-t-3xl p-4 shadow-2xl max-h-[80vh] overflow-y-auto space-y-2 animate-slideUp text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Handle */}
            <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mb-3" />

            <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Meeting Activities & Controls
              </span>
              <span className="font-mono text-xs text-indigo-400 font-semibold">
                {formatElapsedTime(elapsedSeconds)}
              </span>
            </div>

            {/* Screen Share */}
            <button
              type="button"
              onClick={() => {
                onToggleScreenShare?.();
                setMoreOpen(false);
              }}
              className={`w-full text-left p-3 rounded-2xl flex items-center justify-between transition cursor-pointer ${
                isScreenSharing
                  ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                  : 'bg-white/5 hover:bg-white/10 text-slate-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <Share2 className="w-5 h-5 text-indigo-400" />
                <span className="text-sm font-medium">
                  {isScreenSharing ? 'Stop Presenting Screen' : 'Present Screen'}
                </span>
              </div>
            </button>

            {/* Camera Filters & Effects */}
            {onOpenVisualEffects && (
              <button
                type="button"
                onClick={() => {
                  onOpenVisualEffects();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-between transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-pink-400" />
                  <span className="text-sm font-medium">Camera Filters & Effects</span>
                </div>
                {hasActiveEffect && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300">
                    Active
                  </span>
                )}
              </button>
            )}

            {/* Closed Captions Subtitles */}
            {(onToggleCaptions || onToggleTranscript) && (
              <button
                type="button"
                onClick={() => {
                  (onToggleCaptions || onToggleTranscript)();
                  setMoreOpen(false);
                }}
                className={`w-full text-left p-3 rounded-2xl flex items-center justify-between transition cursor-pointer ${
                  captionsEnabled
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Captions className="w-5 h-5 text-sky-400" />
                  <span className="text-sm font-medium">
                    {captionsEnabled ? 'Turn Off Subtitles' : 'Live Movie Subtitles (CC)'}
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-amber-400">
                  {getCaptionLangBadge(captionLanguage)}
                </span>
              </button>
            )}

            {/* Live Translation */}
            {onToggleLiveTranslation && (
              <button
                type="button"
                onClick={() => {
                  onToggleLiveTranslation();
                  setMoreOpen(false);
                }}
                className={`w-full text-left p-3 rounded-2xl flex items-center justify-between transition cursor-pointer ${
                  liveTranslationEnabled
                    ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                    : 'bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Languages className="w-5 h-5 text-indigo-400" />
                  <span className="text-sm font-medium">Live Speech Translation</span>
                </div>
                <span className="text-[11px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded font-mono font-bold">
                  {translationTargetLang.toUpperCase()}
                </span>
              </button>
            )}

            {/* Live Polls */}
            {onTogglePolls && (
              <button
                type="button"
                onClick={() => {
                  onTogglePolls();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-between transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <BarChart2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-sm font-medium">Activities & Live Polls</span>
                </div>
                {unvotedActivePollsCount > 0 && (
                  <span className="text-xs bg-emerald-500 text-white font-bold px-2 py-0.5 rounded-full">
                    {unvotedActivePollsCount}
                  </span>
                )}
              </button>
            )}

            {/* Meeting Transcript & AI Summary */}
            {onToggleTranscript && (
              <button
                type="button"
                onClick={() => {
                  onToggleTranscript();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-3 transition cursor-pointer"
              >
                <FileText className="w-5 h-5 text-sky-400" />
                <span className="text-sm font-medium">Transcript & AI Summary</span>
              </button>
            )}

            {/* Sound Settings */}
            <button
              type="button"
              onClick={() => {
                onOpenSoundSettings?.();
                setMoreOpen(false);
              }}
              className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-3 transition cursor-pointer"
            >
              <Sliders className="w-5 h-5 text-indigo-400" />
              <span className="text-sm font-medium">Sound & Audio Settings</span>
            </button>

            {/* Breakout Rooms */}
            {isHost && onOpenBreakoutRooms && (
              <button
                type="button"
                onClick={() => {
                  onOpenBreakoutRooms();
                  setMoreOpen(false);
                }}
                className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-3 transition cursor-pointer"
              >
                <Grid className="w-5 h-5 text-purple-400" />
                <span className="text-sm font-medium">Breakout Rooms</span>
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
                className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-3 transition cursor-pointer"
              >
                {isRecording ? (
                  <>
                    <StopCircle className="w-5 h-5 text-rose-500 animate-pulse" />
                    <span className="text-sm font-medium text-rose-400">
                      Stop Recording ({Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, '0')})
                    </span>
                  </>
                ) : (
                  <>
                    <Circle className="w-5 h-5 text-rose-400" />
                    <span className="text-sm font-medium">Record Meeting</span>
                  </>
                )}
              </button>
            )}

            {/* Copy Meeting Link */}
            <button
              type="button"
              onClick={() => {
                onCopyLink?.();
                setMoreOpen(false);
              }}
              className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-between transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                {copiedLink ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
                <span className="text-sm font-medium">
                  {copiedLink ? 'Meeting Link Copied!' : 'Copy Meeting Link'}
                </span>
              </div>
            </button>

            {/* Subtitle Language Switcher in Mobile Sheet */}
            {onCaptionLanguageChange && (
              <div className="pt-2 border-t border-white/10">
                <span className="block text-xs text-slate-400 mb-2">Subtitle Language:</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onCaptionLanguageChange('en-IN');
                      setMoreOpen(false);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      captionLanguage === 'en-IN'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    <span>English (India)</span>
                    {captionLanguage === 'en-IN' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCaptionLanguageChange('hi-IN');
                      setMoreOpen(false);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      captionLanguage === 'hi-IN'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    <span>Hinglish (Hindi)</span>
                    {captionLanguage === 'hi-IN' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCaptionLanguageChange('mr-IN');
                      setMoreOpen(false);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      captionLanguage === 'mr-IN'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    <span>Marathi (मराठी)</span>
                    {captionLanguage === 'mr-IN' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCaptionLanguageChange('en-US');
                      setMoreOpen(false);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      captionLanguage === 'en-US'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    <span>English (US)</span>
                    {captionLanguage === 'en-US' && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* DESKTOP & TABLET DOCK (Screens >= 640px)                  */}
      {/* ======================================================== */}
      {/* Left Section: Live Meeting Elapsed Timer */}
      <div className="hidden sm:flex items-center shrink-0 min-w-0 select-none">
        <span className="text-xs sm:text-base font-semibold text-white/95 font-mono tracking-wider pl-0.5 sm:pl-1" title="Meeting duration">
          {formatElapsedTime(elapsedSeconds)}
        </span>
      </div>

      {/* Center Section: Google Meet Dock Bar */}
      <div className="hidden sm:flex flex-1 min-w-0 items-center gap-1.5 sm:gap-2.5 justify-center flex-wrap px-1">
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
            title={
              isAudioLockedByHost && !isHost
                ? 'Microphone locked by host'
                : isAudioMuted
                ? 'Turn on microphone'
                : 'Turn off microphone'
            }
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
        <div className="inline-flex items-center rounded-full overflow-visible bg-[#28292a] p-0.5 shadow-sm relative" ref={cameraMenuRef}>
          <button
            type="button"
            onClick={onToggleVideo}
            className={`relative p-2.5 sm:px-3 sm:py-2.5 rounded-full transition cursor-pointer ${
              isVideoMuted
                ? 'bg-[#ea4335] text-white shadow-md'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title={
              isVideoLockedByHost && !isHost
                ? 'Camera locked by host'
                : isVideoMuted
                ? 'Turn on camera'
                : 'Turn off camera'
            }
          >
            {isVideoMuted ? (
              <VideoOff className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            ) : (
              <Video className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            )}
            {hasActiveEffect && !isVideoMuted && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-amber-400 rounded-full ring-2 ring-[#28292a]" title="Visual effects active" />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCameraMenuOpen((prev) => !prev);
            }}
            className="px-1.5 py-2 text-slate-400 hover:text-white transition cursor-pointer"
            title="Video & visual effects settings"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>

          {cameraMenuOpen && (
            <div className="absolute bottom-full mb-3 left-0 w-52 bg-[#28292a] border border-white/10 rounded-2xl p-1.5 shadow-2xl z-50 text-xs space-y-1 animate-fadeIn">
              <button
                type="button"
                onClick={() => {
                  onOpenVisualEffects?.();
                  setCameraMenuOpen(false);
                }}
                className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-pink-400" />
                <span>Camera filters & effects</span>
              </button>
            </div>
          )}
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
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer active:scale-95 ${
              reactionsOpen || reactionsDrawerOpen
                ? 'bg-[#a8c7fa] text-[#041e49]'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title="Send a reaction"
          >
            <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {reactionsOpen && (
            <div className="hidden sm:flex absolute bottom-full mb-3 left-1/2 -translate-x-1/2 max-w-[calc(100vw-1rem)] bg-[#202124]/95 backdrop-blur-xl border border-white/10 rounded-full px-2 sm:px-3 py-1.5 shadow-2xl items-center gap-1 sm:gap-1.5 z-50 animate-fadeIn overflow-x-auto no-scrollbar">
              {emojiList.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => handleEmojiClick(e, emoji)}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full hover:bg-white/10 active:scale-90 text-lg sm:text-xl flex items-center justify-center hover:scale-125 transition-transform duration-150 cursor-pointer"
                  title={emoji}
                >
                  <span className="select-none pointer-events-none">{emoji}</span>
                </button>
              ))}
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
                {getCaptionLangBadge(captionLanguage)}
              </span>
            )}
          </button>
        )}

        {/* 5b. Live Speech Translation Toggle (English -> Hindi by default) */}
        {onToggleLiveTranslation && (
          <button
            type="button"
            onClick={onToggleLiveTranslation}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer relative ${
              liveTranslationEnabled
                ? 'bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-600 text-white shadow-lg ring-2 ring-indigo-300 scale-105'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title={
              liveTranslationEnabled
                ? 'Turn off live translation'
                : `Turn on live translation (English -> ${translationTargetLang === 'hi' ? 'Hindi' : translationTargetLang.toUpperCase()})`
            }
          >
            <Languages className="w-4 h-4 sm:w-5 sm:h-5" />
            <span
              className={`absolute -top-1 -right-1 text-[9px] font-extrabold px-1 rounded-full leading-tight border border-[#1e1f20] ${
                liveTranslationEnabled
                  ? 'bg-amber-400 text-black shadow-sm'
                  : 'bg-indigo-600 text-white'
              }`}
            >
              {translationTargetLang.toUpperCase()}
            </span>
          </button>
        )}

        {/* 6. Raise Hand Toggle */}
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

        {/* 8. More Options Dropdown */}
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

              {onOpenVisualEffects && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenVisualEffects();
                    setMoreOpen(false);
                  }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-pink-400" />
                  <span>Camera filters & effects</span>
                </button>
              )}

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

              {onToggleLiveTranslation && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleLiveTranslation();
                    setMoreOpen(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between transition cursor-pointer ${
                    liveTranslationEnabled
                      ? 'text-indigo-400 font-semibold bg-indigo-500/10'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Languages className="w-4 h-4 text-indigo-400" />
                    <span>Live speech translation</span>
                  </div>
                  <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded font-mono font-bold">
                    {translationTargetLang.toUpperCase()}
                  </span>
                </button>
              )}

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

              {onCaptionLanguageChange && (
                <div className="pt-2 mt-1 border-t border-white/10 px-2.5 pb-1">
                  <div className="flex items-center justify-between text-slate-400 mb-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                      <Captions className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Subtitle Language</span>
                    </span>
                    <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                      {getCaptionLangLabel(captionLanguage)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCaptionLanguageChange('en-IN')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center justify-center gap-1 ${
                        captionLanguage === 'en-IN'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      <span>English (India)</span>
                      {captionLanguage === 'en-IN' && <Check className="w-3 h-3 text-white ml-0.5" />}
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
                      <span>Hinglish (Hindi)</span>
                      {captionLanguage === 'hi-IN' && <Check className="w-3 h-3 text-white ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onCaptionLanguageChange('mr-IN')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center justify-center gap-1 ${
                        captionLanguage === 'mr-IN'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      <span>Marathi (मराठी)</span>
                      {captionLanguage === 'mr-IN' && <Check className="w-3 h-3 text-white ml-0.5" />}
                    </button>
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

        {/* 9. End Call Button (Google Meet Red Oval) */}
        <button
          type="button"
          onClick={onLeave}
          className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-[#ea4335] hover:bg-[#d93025] text-white font-bold transition hover:scale-105 active:scale-95 shadow-md flex items-center justify-center cursor-pointer ml-1"
          title="Leave call"
        >
          <PhoneOff className="w-5 h-5 fill-current" />
        </button>
      </div>

      {/* Right Section: Polls & Chat Buttons (Desktop / Tablet) */}
      <div className="hidden sm:flex items-center gap-1 sm:gap-2 shrink-0">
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
      </div>
    </footer>
  );
};

export default MeetingToolbar;
