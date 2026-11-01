import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import ReactDOM from 'react-dom';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  ExternalLink,
  X,
  Maximize2,
  Users,
  Monitor,
  Shield,
  Crown,
  Pin,
  Share2,
  Smile,
} from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';
import { getParticipantTheme } from './ParticipantVideoTile.jsx';

/**
 * FloatingPipPortal
 * Renders a Google Meet-style floating meeting window inside a Document Picture-in-Picture window.
 * Uses ReactDOM.createPortal to maintain React state bindings with the main application.
 */
export const FloatingPipPortal = ({
  pipWindow,
  meetingTitle = 'Vilo Meeting',
  meetingCode = '',
  localUser = null,
  localStream = null,
  isAudioMuted = false,
  isVideoMuted = false,
  isAudioLockedByHost = false,
  isVideoLockedByHost = false,
  isHost = false,
  remoteParticipants = new Map(),
  activePresenter = null,
  isScreenSharing = false,
  screenStream = null,
  pinnedSocketId = null,
  onPinParticipant = null,
  reactions = [],
  onSendReaction = null,
  onToggleScreenShare = null,
  onToggleAudio,
  onToggleVideo,
  onFocusMainTab,
  onClosePip,
  onLeaveMeeting,
}) => {
  const pipVideoRef = useRef(null);
  const [mounted, setMounted] = useState(false);
  const [pipReactionsOpen, setPipReactionsOpen] = useState(false);
  const [pipParticles, setPipParticles] = useState([]);
  const processedPipReactionIdsRef = useRef(new Set());

  // Ingest styles from main window to PiP window
  useEffect(() => {
    if (!pipWindow) return;
    const pipDoc = pipWindow.document;

    pipDoc.title = `Vilo — ${meetingTitle || meetingCode || 'Meeting'}`;

    // Apply baseline styling to the PiP window document
    pipDoc.body.style.margin = '0';
    pipDoc.body.style.padding = '0';
    pipDoc.body.style.backgroundColor = '#121316';
    pipDoc.body.style.color = '#ffffff';
    pipDoc.body.style.fontFamily = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
    pipDoc.body.style.overflow = 'hidden';
    pipDoc.body.style.height = '100vh';
    pipDoc.body.style.width = '100vw';

    // Copy stylesheet links and inline style tags from opener document
    const copiedElements = [];
    [...document.querySelectorAll('link[rel="stylesheet"], style')].forEach((el) => {
      try {
        const cloned = el.cloneNode(true);
        pipDoc.head.appendChild(cloned);
        copiedElements.push(cloned);
      } catch (e) {
        // Fallback for cross-origin styles
      }
    });

    // Custom PiP micro-resets and guaranteed straight-upward emoji animations
    const customStyle = pipDoc.createElement('style');
    customStyle.textContent = `
      * { box-sizing: border-box; }
      body { margin: 0; padding: 0; background-color: #121316; }
      @keyframes pulseGlow { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
      .animate-pulse-slow { animation: pulseGlow 2s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
      @keyframes emojiStraightUp {
        0% { opacity: 0; transform: translateY(0); }
        8% { opacity: 1; transform: translateY(-5vh); }
        65% { opacity: 1; transform: translateY(-45vh); }
        82% { opacity: 0.65; transform: translateY(-60vh); }
        94% { opacity: 0.25; transform: translateY(-72vh); }
        100% { opacity: 0; transform: translateY(-80vh); }
      }
    `;
    pipDoc.head.appendChild(customStyle);
    copiedElements.push(customStyle);

    setMounted(true);

    return () => {
      copiedElements.forEach((el) => {
        try { el.remove(); } catch (e) {}
      });
      setMounted(false);
    };
  }, [pipWindow, meetingTitle, meetingCode]);

  // Synchronize incoming reactions into PiP window floating stream
  useEffect(() => {
    if (!reactions || reactions.length === 0) return;
    const now = Date.now();
    const newParticles = [];

    for (const r of reactions) {
      const eventKey = r.eventId || r.id;
      if (!eventKey || processedPipReactionIdsRef.current.has(eventKey)) continue;
      processedPipReactionIdsRef.current.add(eventKey);

      if (processedPipReactionIdsRef.current.size > 100) {
        const arr = Array.from(processedPipReactionIdsRef.current);
        processedPipReactionIdsRef.current = new Set(arr.slice(-50));
      }

      const laneIndex = processedPipReactionIdsRef.current.size % 5;
      const leftPercent = 18 + laneIndex * 16;
      const pId = `pip_r_${eventKey}_${now}`;
      newParticles.push({
        id: pId,
        emoji: r.emoji || r.reaction || '❤️',
        userName: r.userName || 'Participant',
        leftPercent,
      });

      setTimeout(() => {
        setPipParticles((prev) => prev.filter((p) => p.id !== pId));
      }, 2900);
    }

    if (newParticles.length > 0) {
      setPipParticles((prev) => [...prev, ...newParticles].slice(-10));
    }
  }, [reactions]);

  // Determine the primary stream and participant to feature in PiP
  // Hierarchy: 1. Pinned target (Pin always wins!) -> 2. Screen presentation -> 3. Remote active speaker -> 4. Local user
  const { displayStream, displayName, displayPhoto, isShowingScreen, isDisplayLocal, displayRole, isPinned } = useMemo(() => {
    // 1. PIN PRIORITY: If user pinned a participant or screen, prioritize it first!
    if (pinnedSocketId) {
      if (pinnedSocketId === 'local') {
        return {
          displayStream: localStream,
          displayName: (localUser?.name || 'You') + ' (You)',
          displayPhoto: localUser?.profilePhoto || localUser?.photoURL || localUser?.photo || '',
          isShowingScreen: false,
          isDisplayLocal: true,
          displayRole: isHost ? 'HOST' : 'PARTICIPANT',
          isPinned: true,
        };
      }

      if (pinnedSocketId === 'screen' || (activePresenter && pinnedSocketId === activePresenter.socketId)) {
        const pStream = activePresenter?.stream || screenStream;
        return {
          displayStream: pStream,
          displayName: activePresenter?.name ? `${activePresenter.name} (Screen)` : 'Screen Presentation',
          displayPhoto: activePresenter?.photo || localUser?.profilePhoto || '',
          isShowingScreen: true,
          isDisplayLocal: Boolean(activePresenter?.isLocal || isScreenSharing),
          displayRole: activePresenter?.role || 'attendee',
          isPinned: true,
        };
      }

      const pinnedRemote = remoteParticipants.get(pinnedSocketId);
      if (pinnedRemote) {
        const u = pinnedRemote.user || {};
        return {
          displayStream: pinnedRemote.stream,
          displayName: u.name || pinnedRemote.name || 'Participant',
          displayPhoto: u.profilePhoto || u.photoURL || pinnedRemote.photo || '',
          isShowingScreen: false,
          isDisplayLocal: false,
          displayRole: u.role || pinnedRemote.role || 'attendee',
          isPinned: true,
        };
      }
    }

    // 2. SCREEN PRESENTATION PRIORITY (when nothing is explicitly pinned)
    if (activePresenter && activePresenter.stream) {
      return {
        displayStream: activePresenter.stream,
        displayName: activePresenter.name ? `${activePresenter.name} (Presenting)` : 'Screen Presentation',
        displayPhoto: activePresenter.photo || '',
        isShowingScreen: true,
        isDisplayLocal: Boolean(activePresenter.isLocal),
        displayRole: activePresenter.role || 'attendee',
        isPinned: false,
      };
    }

    if (isScreenSharing && screenStream) {
      return {
        displayStream: screenStream,
        displayName: 'Your Screen Share',
        displayPhoto: localUser?.profilePhoto || '',
        isShowingScreen: true,
        isDisplayLocal: true,
        displayRole: isHost ? 'HOST' : 'PARTICIPANT',
        isPinned: false,
      };
    }

    // 3. REMOTE PARTICIPANTS PRIORITY: Active speaker or first remote participant with camera
    const remoteList = Array.from(remoteParticipants.values());
    if (remoteList.length > 0) {
      const remoteWithVideo = remoteList.find((p) => p.stream && p.videoEnabled && !p.isVideoMuted);
      const chosen = remoteWithVideo || remoteList[0];
      const u = chosen.user || {};
      return {
        displayStream: chosen.stream,
        displayName: u.name || chosen.name || 'Participant',
        displayPhoto: u.profilePhoto || u.photoURL || chosen.photo || '',
        isShowingScreen: false,
        isDisplayLocal: false,
        displayRole: u.role || chosen.role || 'attendee',
        isPinned: false,
      };
    }

    // 4. FALLBACK: Local user
    return {
      displayStream: localStream,
      displayName: (localUser?.name || 'You') + ' (You)',
      displayPhoto: localUser?.profilePhoto || localUser?.photoURL || localUser?.photo || '',
      isShowingScreen: false,
      isDisplayLocal: true,
      displayRole: isHost ? 'HOST' : 'PARTICIPANT',
      isPinned: false,
    };
  }, [pinnedSocketId, activePresenter, isScreenSharing, screenStream, remoteParticipants, localStream, localUser, isHost]);

  // Check if real live video is available (strictly excluding black dummy tracks)
  const hasRealVideo = Boolean(
    displayStream &&
    displayStream.getVideoTracks?.().some((t) => t.enabled && t.readyState === 'live' && !t._isDummy && !t.label?.toLowerCase().includes('dummy')) &&
    (isDisplayLocal ? !isVideoMuted : true)
  );

  // Callback ref: immediately attaches stream and starts playback the instant the <video> element mounts
  const attachVideoNode = useCallback((videoNode) => {
    pipVideoRef.current = videoNode;
    if (!videoNode) return;

    if (displayStream && hasRealVideo) {
      if (videoNode.srcObject !== displayStream) {
        videoNode.srcObject = displayStream;
      }
      videoNode.muted = true;
      videoNode.defaultMuted = true;
      videoNode.play().catch(() => {});
    } else {
      videoNode.srcObject = null;
    }
  }, [displayStream, hasRealVideo]);

  // Also synchronize on displayStream, hasRealVideo, or mounted changes
  useEffect(() => {
    const video = pipVideoRef.current;
    if (!video) return;

    if (displayStream && hasRealVideo) {
      if (video.srcObject !== displayStream) {
        video.srcObject = displayStream;
      }
      video.muted = true;
      video.defaultMuted = true;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [displayStream, hasRealVideo, mounted]);

  if (!pipWindow || !mounted) return null;

  const theme = getParticipantTheme(displayName || 'pip_user', 0);
  const totalCount = 1 + remoteParticipants.size;

  const content = (
    <div className="relative w-screen h-screen bg-[#121316] text-white flex flex-col overflow-hidden select-none font-sans">
      {/* Top Header Bar */}
      <header className="relative z-20 px-3 py-1.5 bg-[#1e1f20]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {/* Vilo Logo Badge */}
          <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center shadow-sm shrink-0">
            <svg viewBox="18 16 85 66" fill="none" className="w-3.5 h-3.5">
              <path d="M 76 38 L 94 30 C 97.5 28.5 101 31 101 35 L 101 61 C 101 65 97.5 67.5 94 66 L 76 58 Z" fill="#60A5FA" />
              <path fillRule="evenodd" clipRule="evenodd" d="M 36 18 C 30 18 24 22 22 28 C 20 34 21 41 25 47 L 42 74 C 45 79 51 82 57 80 C 62 78 65 73 67 68 L 79 38 C 81 33 80 27 76 23 C 72 19 66 18 60 18 Z M 40 32 C 37 32 35 34 36 37 L 45 56 C 46 58 49 60 52 59 C 55 58 56 55 57 53 L 64 36 C 65 33 63 32 60 32 Z" fill="#818CF8" />
            </svg>
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-bold text-white tracking-wide truncate">Vilo</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            {totalCount > 1 && (
              <span className="text-[10px] text-slate-400 font-medium flex items-center gap-0.5">
                <Users className="w-2.5 h-2.5" />
                <span>{totalCount}</span>
              </span>
            )}
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onFocusMainTab}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            title="Return to main meeting tab"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClosePip}
            className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
            title="Close floating window"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Center Video / Active Participant Stage */}
      <main className="relative flex-1 w-full min-h-0 bg-[#0f1115] flex items-center justify-center overflow-hidden">
        {/* Live Video Element with Callback Ref */}
        <video
          ref={attachVideoNode}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={(e) => {
            e.currentTarget.play().catch(() => {});
          }}
          className={`w-full h-full ${
            isShowingScreen ? 'object-contain bg-black' : 'object-cover'
          } transition-opacity duration-200 ${
            hasRealVideo ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
          } ${isDisplayLocal && !isShowingScreen ? 'scale-x-[-1]' : ''}`}
        />

        {/* Fallback Concentric User Avatar when Camera is Off (NEVER a black void) */}
        {!hasRealVideo && (
          <div className={`w-full h-full flex flex-col items-center justify-center p-2 text-center select-none ${theme.tileGradient}`}>
            <UserAvatar
              user={{ name: displayName, profilePhoto: displayPhoto, photoURL: displayPhoto, photo: displayPhoto }}
              photo={displayPhoto}
              size="lg"
              customGradient={theme.avatarGradient}
              showStatus={false}
              className={`border-2 ${theme.borderColor || 'border-indigo-400'} shadow-xl`}
            />
          </div>
        )}

        {/* Floating Emojis inside PiP Stage */}
        {pipParticles.length > 0 && (
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden select-none">
            {pipParticles.map((p) => (
              <div
                key={p.id}
                className="absolute bottom-3 pointer-events-none flex items-center gap-1.5 will-change-transform"
                style={{
                  left: `${p.leftPercent || 25}%`,
                  animationName: 'emojiStraightUp',
                  animationDuration: '2.8s',
                  animationTimingFunction: 'cubic-bezier(0.2, 0.6, 0.35, 1)',
                  animationFillMode: 'forwards',
                }}
              >
                <span className="text-2xl drop-shadow select-none">{p.emoji}</span>
              </div>
            ))}
          </div>
        )}

        {/* Top Badges (Pinned / Presenting / Host) */}
        <div className="absolute top-2 left-2 flex items-center gap-1 z-10 pointer-events-none">
          {isPinned && (
            <span className="bg-indigo-600/95 text-white font-semibold text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 shadow">
              <Pin className="w-2.5 h-2.5" />
              <span>Pinned</span>
            </span>
          )}
          {isShowingScreen && (
            <span className="bg-emerald-600/90 text-white font-semibold text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 shadow">
              <Monitor className="w-2.5 h-2.5" />
              <span>Presenting</span>
            </span>
          )}
          {displayRole?.toLowerCase() === 'host' && (
            <span className="bg-amber-500/90 text-slate-950 font-bold text-[9px] uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow">
              <Crown className="w-2.5 h-2.5" />
              <span>Host</span>
            </span>
          )}
        </div>

        {/* Participant Name Pill (Bottom Left) */}
        <div className="absolute bottom-2 left-2 z-10 pointer-events-none">
          <span className="bg-black/60 backdrop-blur-md text-white text-[10px] font-medium px-2 py-0.5 rounded-md border border-white/10 shadow-sm max-w-[200px] truncate block">
            {displayName}
          </span>
        </div>
      </main>

      {/* Bottom Floating Action Dock Bar */}
      <footer className="relative z-20 px-3 py-2 bg-[#1e1f20] border-t border-white/10 flex items-center justify-center gap-2 shrink-0">
        {/* 1. Microphone Toggle */}
        <button
          type="button"
          onClick={onToggleAudio}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
            isAudioMuted
              ? 'bg-[#ea4335] text-white shadow'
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
          {isAudioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>

        {/* 2. Camera Toggle */}
        <button
          type="button"
          onClick={onToggleVideo}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
            isVideoMuted
              ? 'bg-[#ea4335] text-white shadow'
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
          {isVideoMuted ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
        </button>

        {/* 3. Screen Share Toggle */}
        {onToggleScreenShare && (
          <button
            type="button"
            onClick={onToggleScreenShare}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              isScreenSharing
                ? 'bg-[#a8c7fa] text-[#041e49] shadow font-bold'
                : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
            }`}
            title={isScreenSharing ? 'Stop presenting' : 'Share screen'}
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        )}

        {/* 4. Emoji Reactions with Popover appearing right above */}
        {onSendReaction && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setPipReactionsOpen(!pipReactionsOpen)}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                pipReactionsOpen
                  ? 'bg-[#a8c7fa] text-[#041e49]'
                  : 'bg-[#3c4043] hover:bg-[#4a4e52] text-white'
              }`}
              title="Send emoji reaction"
            >
              <Smile className="w-3.5 h-3.5" />
            </button>

            {/* Emoji Popover - appears directly above the button */}
            {pipReactionsOpen && (
              <>
                {/* Backdrop to dismiss on outside click */}
                <div
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setPipReactionsOpen(false)}
                />
                <div className="absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 bg-[#202124]/95 backdrop-blur-xl border border-white/15 rounded-full px-2 py-1 shadow-2xl flex items-center gap-1 z-50 whitespace-nowrap animate-fadeIn">
                  {['❤️', '👍', '🎉', '👏', '😂', '🔥', '😍', '😮', '🤔'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onSendReaction(emoji);
                        setPipReactionsOpen(false);
                      }}
                      className="w-7 h-7 rounded-full hover:bg-white/10 active:scale-90 text-sm flex items-center justify-center hover:scale-125 transition-transform duration-150 cursor-pointer select-none"
                      title={emoji}
                    >
                      <span>{emoji}</span>
                    </button>
                  ))}
                  {/* Downward indicator caret */}
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#202124] rotate-45 border-r border-b border-white/15 pointer-events-none" />
                </div>
              </>
            )}
          </div>
        )}

        {/* 5. Return to Full Meeting Tab */}
        <button
          type="button"
          onClick={onFocusMainTab}
          className="w-8 h-8 rounded-full bg-[#3c4043] hover:bg-[#4a4e52] text-white flex items-center justify-center transition cursor-pointer"
          title="Return to full meeting tab"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        {/* 6. Hang up / Leave Call */}
        {onLeaveMeeting && (
          <button
            type="button"
            onClick={onLeaveMeeting}
            className="w-8 h-8 rounded-full bg-[#ea4335] hover:bg-rose-700 text-white flex items-center justify-center transition cursor-pointer shadow-md"
            title="Leave call"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        )}
      </footer>
    </div>
  );

  return ReactDOM.createPortal(content, pipWindow.document.body);
};

export default FloatingPipPortal;
