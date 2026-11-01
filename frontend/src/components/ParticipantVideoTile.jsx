import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Mic, MicOff, Crown, ShieldCheck, Hand, Monitor, Pin, Wifi, WifiOff, Volume2 } from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';

/**
 * Curated, coordinated 8-color palette:
 * emerald green, royal blue, purple, teal, amber, rose, indigo, slate.
 * Subtle, rich, elegant gradients that look stunning in dark mode.
 */
export const PARTICIPANT_THEMES = [
  {
    name: 'emerald',
    tileGradient: 'bg-gradient-to-br from-[#064e3b] via-[#022c22] to-[#01140e]',
    avatarGradient: 'from-emerald-500 to-teal-700',
    borderColor: 'border-emerald-400',
    ringColor: 'ring-emerald-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(16,185,129,0.35)]',
  },
  {
    name: 'royal-blue',
    tileGradient: 'bg-gradient-to-br from-[#1e3a8a] via-[#172554] to-[#0b132b]',
    avatarGradient: 'from-blue-600 to-indigo-700',
    borderColor: 'border-blue-400',
    ringColor: 'ring-blue-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(59,130,246,0.35)]',
  },
  {
    name: 'purple',
    tileGradient: 'bg-gradient-to-br from-[#3b0764] via-[#240046] to-[#10002b]',
    avatarGradient: 'from-purple-600 to-violet-700',
    borderColor: 'border-purple-400',
    ringColor: 'ring-purple-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(168,85,247,0.35)]',
  },
  {
    name: 'teal',
    tileGradient: 'bg-gradient-to-br from-[#134e4a] via-[#042f2e] to-[#011a19]',
    avatarGradient: 'from-teal-500 to-cyan-700',
    borderColor: 'border-teal-400',
    ringColor: 'ring-teal-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(20,184,166,0.35)]',
  },
  {
    name: 'amber',
    tileGradient: 'bg-gradient-to-br from-[#451a03] via-[#2b1002] to-[#140801]',
    avatarGradient: 'from-amber-500 to-orange-700',
    borderColor: 'border-amber-400',
    ringColor: 'ring-amber-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(245,158,11,0.35)]',
  },
  {
    name: 'rose',
    tileGradient: 'bg-gradient-to-br from-[#4c0519] via-[#2a040e] to-[#120106]',
    avatarGradient: 'from-rose-500 to-pink-700',
    borderColor: 'border-rose-400',
    ringColor: 'ring-rose-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(244,63,94,0.35)]',
  },
  {
    name: 'indigo',
    tileGradient: 'bg-gradient-to-br from-[#1e1b4b] via-[#100d33] to-[#07051a]',
    avatarGradient: 'from-indigo-600 to-blue-800',
    borderColor: 'border-indigo-400',
    ringColor: 'ring-indigo-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(99,102,241,0.35)]',
  },
  {
    name: 'slate',
    tileGradient: 'bg-gradient-to-br from-[#1e293b] via-[#0f172a] to-[#020617]',
    avatarGradient: 'from-slate-600 to-zinc-800',
    borderColor: 'border-slate-400',
    ringColor: 'ring-slate-400/50',
    glowColor: 'shadow-[0_0_24px_rgba(148,163,184,0.35)]',
  },
];

/**
 * Deterministically assign a theme using the participant's stable unique ID.
 * An optional index perturbation avoids assigning the same color to adjacent tiles.
 */
export const getParticipantTheme = (identifier = '', index = 0) => {
  const str = String(identifier || '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  let themeIndex = Math.abs(hash) % PARTICIPANT_THEMES.length;
  if (typeof index === 'number' && index > 0) {
    themeIndex = (themeIndex + index) % PARTICIPANT_THEMES.length;
  }
  return PARTICIPANT_THEMES[themeIndex];
};

export const ParticipantVideoTile = ({
  participantId = '',
  index = 0,
  stream = null,
  name = 'Participant',
  photo = '',
  isLocal = false,
  role = 'attendee', // 'host' | 'co-host' | 'attendee'
  isAudioMuted = false,
  isVideoMuted = false,
  isScreenSharing = false,
  isHandRaised = false,
  handRaisedOrder = null,
  networkQuality = null,
  isPinned = false,
  isPip = false,
  onPin = null,
  fitMode = null,
  connectionStatus = 'connected', // 'connected' | 'reconnecting' | 'connecting' | 'disconnected'
  avatarSize = null,
}) => {
  const videoRef = useRef(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [trackRevision, setTrackRevision] = useState(0);

  // Dynamically listen to stream and track events so remote camera arrival triggers immediate re-render
  useEffect(() => {
    if (!stream) return;
    const handleTrackChange = () => setTrackRevision((r) => r + 1);

    stream.addEventListener('addtrack', handleTrackChange);
    stream.addEventListener('removetrack', handleTrackChange);

    const tracks = stream.getTracks();
    tracks.forEach((t) => {
      t.addEventListener('unmute', handleTrackChange);
      t.addEventListener('mute', handleTrackChange);
      t.addEventListener('ended', handleTrackChange);
    });

    return () => {
      stream.removeEventListener('addtrack', handleTrackChange);
      stream.removeEventListener('removetrack', handleTrackChange);
      tracks.forEach((t) => {
        t.removeEventListener('unmute', handleTrackChange);
        t.removeEventListener('mute', handleTrackChange);
        t.removeEventListener('ended', handleTrackChange);
      });
    };
  }, [stream]);

  // Check if real live camera video track is present
  const hasRealVideoTrack = Boolean(
    stream &&
    stream.getVideoTracks?.().some(
      (t) => t.readyState !== 'ended' && !t._isDummy && !t.label?.toLowerCase().includes('dummy')
    )
  );
  const hasVideo = !isVideoMuted && hasRealVideoTrack;

  // Callback ref: immediately attaches stream and starts playback the instant the <video> element mounts
  const attachVideo = useCallback((video) => {
    videoRef.current = video;
    if (!video) return;

    if (stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      if (isLocal) {
        video.muted = true;
        video.defaultMuted = true;
        video.volume = 0;
      } else {
        video.muted = false;
        video.defaultMuted = false;
      }
      video.play().catch((err) => {
        if (err.name !== 'AbortError') console.warn('[VideoTile] play error:', err.message);
      });
    } else {
      video.srcObject = null;
    }
  }, [stream, isLocal]);

  // Hook up video stream and ensure playback starts reliably without black frames
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      if (isLocal) {
        video.muted = true;
        video.defaultMuted = true;
        video.volume = 0;
      } else {
        video.muted = false;
        video.defaultMuted = false;
      }
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (err.name !== 'AbortError') {
            console.warn('[VideoTile] play error:', err.message);
          }
        });
      }
    } else {
      video.srcObject = null;
    }
  }, [stream, isLocal, hasVideo, trackRevision]);

  // Real-time audio activity detection via Web Audio API (Active Speaker)
  useEffect(() => {
    if (isAudioMuted || !stream) {
      setIsSpeaking(false);
      return;
    }

    const audioTracks = stream.getAudioTracks?.();
    if (!audioTracks || audioTracks.length === 0 || !audioTracks[0].enabled) {
      setIsSpeaking(false);
      return;
    }

    let audioContext = null;
    let analyser = null;
    let source = null;
    let animFrame = null;
    let isCancelled = false;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
      }

      analyser = audioContext.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.4;

      source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      let speakCounter = 0;

      const checkVolume = () => {
        if (isCancelled) return;
        analyser.getByteFrequencyData(buffer);

        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          sum += buffer[i];
        }
        const avg = sum / buffer.length;

        // Sound intensity threshold
        if (avg > 15) {
          speakCounter = 6;
          setIsSpeaking(true);
        } else if (speakCounter > 0) {
          speakCounter--;
        } else {
          setIsSpeaking(false);
        }

        animFrame = requestAnimationFrame(checkVolume);
      };

      animFrame = requestAnimationFrame(checkVolume);
    } catch (err) {
      // AudioContext not allowed or unsupported
    }

    return () => {
      isCancelled = true;
      if (animFrame) cancelAnimationFrame(animFrame);
      if (source) {
        try { source.disconnect(); } catch (e) {}
      }
      if (audioContext) {
        try { audioContext.close(); } catch (e) {}
      }
    };
  }, [stream, isAudioMuted]);

  const isHost = role === 'HOST' || role === 'host';
  const isCoHost = role === 'CO_HOST' || role === 'co-host';
  const resolvedFit = fitMode || (isScreenSharing ? 'contain' : 'cover');

  // Stable, deterministic theme calculated from unique ID + index
  const theme = getParticipantTheme(participantId || name || (isLocal ? 'local_user' : 'remote_user'), index);

  const resolvedAvatarSize = avatarSize || (isPip ? 'xl' : '3xl');

  return (
    <div
      className={`relative w-full h-full rounded-2xl sm:rounded-3xl overflow-hidden flex items-center justify-center transition-all duration-300 shadow-xl group border select-none ${
        isHandRaised
          ? 'ring-2 ring-amber-400 border-amber-400'
          : isSpeaking
          ? 'ring-2 ring-emerald-400 border-emerald-400 shadow-[0_0_25px_rgba(52,211,153,0.35)]'
          : isPinned
          ? 'ring-2 ring-indigo-500 border-indigo-400'
          : 'border-white/10 hover:border-white/20'
      } ${isPip ? 'bg-[#1e293b]' : theme.tileGradient}`}
    >
      {/* WebRTC Video Stream */}
      <video
        ref={attachVideo}
        autoPlay
        playsInline
        muted={isLocal} // Always mute local video element to avoid audio feedback loop
        onLoadedMetadata={(e) => {
          if (isLocal && e.currentTarget) {
            e.currentTarget.muted = true;
            e.currentTarget.defaultMuted = true;
            e.currentTarget.volume = 0;
          }
          videoRef.current?.play?.().catch(() => {});
        }}
        className={`w-full h-full ${
          resolvedFit === 'contain' ? 'object-contain bg-black' : 'object-cover'
        } transition-opacity duration-300 ${
          hasVideo ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
        } ${isLocal && !isScreenSharing ? 'scale-x-[-1]' : ''}`}
      />

      {/* Fallback Concentric Circular Avatar when Camera is Off */}
      {!hasVideo && (
        <div className="flex flex-col items-center justify-center p-3 sm:p-4 text-center animate-fadeIn select-none pointer-events-none z-0">
          <UserAvatar
            user={{ name, profilePhoto: photo, photoURL: photo, photo }}
            photo={photo}
            size={resolvedAvatarSize}
            customGradient={theme.avatarGradient}
            showStatus={false}
            className={`border-4 ${theme.borderColor || 'border-indigo-400'} shadow-2xl`}
          />
        </div>
      )}

      {/* Connection State Overlay (Reconnecting / Disconnected) */}
      {(connectionStatus === 'reconnecting' || connectionStatus === 'connecting') && (
        <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white">
          <div className="w-6 h-6 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-slate-200">Reconnecting...</span>
        </div>
      )}
      {connectionStatus === 'disconnected' && (
        <div className="absolute inset-0 z-30 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white">
          <WifiOff className="w-6 h-6 text-rose-400" />
          <span className="text-xs font-semibold text-rose-300">Disconnected</span>
        </div>
      )}

      {/* Active Speaker Ring Indicator (Subtle bottom pulse) */}
      {isSpeaking && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 animate-pulse z-10" />
      )}

      {/* Top Left Status Badges: Pinned, Host, Co-Host, Screen Sharing, Raised Hand */}
      <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex items-center gap-1 sm:gap-1.5 z-20 flex-wrap pointer-events-none">
        {isPinned && (
          <span className="bg-indigo-600/95 backdrop-blur-md text-white font-bold text-[10px] uppercase px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-md">
            <Pin className="w-3 h-3 fill-current rotate-45" />
            <span>Pinned</span>
          </span>
        )}

        {isHost && (
          <span className="bg-amber-500/90 backdrop-blur-md text-slate-950 font-bold text-[10px] uppercase px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
            <Crown className="w-3 h-3" />
            <span>Host</span>
          </span>
        )}

        {isCoHost && (
          <span className="bg-indigo-600/90 backdrop-blur-md text-white font-bold text-[10px] uppercase px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
            <ShieldCheck className="w-3 h-3 text-indigo-200" />
            <span>Co-Host</span>
          </span>
        )}

        {isScreenSharing && (
          <span className="bg-emerald-600/90 backdrop-blur-md text-white font-semibold text-[10px] px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
            <Monitor className="w-3 h-3" />
            <span>Sharing</span>
          </span>
        )}

        {isHandRaised && (
          <span className="bg-amber-400 text-slate-950 font-bold text-[11px] px-2.5 py-0.5 rounded-full flex items-center gap-1.5 shadow-md animate-bounce">
            <Hand className="w-3.5 h-3.5 fill-current" />
            <span>{handRaisedOrder ? `${handRaisedOrder}. Raised Hand` : 'Raised Hand'}</span>
          </span>
        )}
      </div>

      {/* Top Right Badges & Controls: Network Quality, Mic Status, Pin Action */}
      <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-20 flex items-center gap-1 sm:gap-1.5">
        {/* Network Quality Badge */}
        {networkQuality && (
          <div
            className={`w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center text-xs shadow-md border ${
              networkQuality.status === 'poor'
                ? 'bg-rose-950/80 text-rose-400 border-rose-800'
                : networkQuality.status === 'unstable'
                ? 'bg-amber-950/80 text-amber-400 border-amber-800'
                : 'bg-black/40 text-emerald-400 border-white/10'
            }`}
            title={`Connection: ${networkQuality.status} (${networkQuality.rtt || 40}ms)`}
          >
            {networkQuality.status === 'poor' ? (
              <WifiOff className="w-3.5 h-3.5" />
            ) : (
              <Wifi className="w-3.5 h-3.5" />
            )}
          </div>
        )}

        {/* Microphone Muted Indicator */}
        {isAudioMuted && (
          <div
            className="w-7 h-7 rounded-full bg-rose-600/90 backdrop-blur-md flex items-center justify-center text-white shadow-md"
            title="Microphone Muted"
          >
            <MicOff className="w-3.5 h-3.5" />
          </div>
        )}

        {/* Speaking Audio Wave Indicator */}
        {isSpeaking && !isAudioMuted && (
          <div
            className="w-7 h-7 rounded-full bg-emerald-600/90 backdrop-blur-md flex items-center justify-center text-white shadow-md animate-pulse"
            title="Speaking"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </div>
        )}

        {/* Pin / Unpin Action Button */}
        {onPin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPin();
            }}
            className={`p-1.5 rounded-full backdrop-blur-md cursor-pointer transition shadow-md ${
              isPinned
                ? 'bg-indigo-600 text-white opacity-100 hover:bg-indigo-500'
                : 'bg-black/60 text-slate-300 opacity-0 group-hover:opacity-100 hover:text-white hover:bg-black/80'
            }`}
            title={isPinned ? 'Unpin participant' : 'Pin participant'}
          >
            <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current rotate-45' : ''}`} />
          </button>
        )}
      </div>

      {/* Bottom Label Bar: Participant Display Name & Speaking Indicator */}
      <div className="absolute bottom-2 left-2 right-2 sm:bottom-3 sm:left-3 sm:right-3 z-20 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-1.5 sm:gap-2 max-w-[85%]">
          {isPip || isLocal ? (
            <div className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-indigo-950/90 border border-indigo-500/40 text-indigo-200 backdrop-blur-md shadow-md truncate">
              <span className="truncate">{name}</span>
              <span className="text-[9px] sm:text-[10px] text-indigo-400 font-normal shrink-0">(You)</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-black/60 border border-white/10 text-white/95 backdrop-blur-md shadow-md truncate">
              {isSpeaking && (
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
              )}
              <span className="truncate">{name}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ParticipantVideoTile;
