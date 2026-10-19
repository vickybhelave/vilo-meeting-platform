import React, { useRef, useEffect } from 'react';
import { Mic, MicOff, Crown, ShieldCheck, Hand, Monitor, Pin, Wifi, WifiOff } from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';

// Dynamic, distinct, crystal-clear color palettes for each user
export const PARTICIPANT_THEMES = [
  {
    name: 'sapphire',
    tileGradient: 'bg-gradient-to-br from-[#1e293b] via-[#0f172a] to-[#020617]',
    avatarGradient: 'from-blue-600 to-indigo-600',
    borderColor: 'border-blue-400',
    ringColor: 'ring-blue-400/40',
  },
  {
    name: 'emerald',
    tileGradient: 'bg-gradient-to-br from-[#064e3b] via-[#022c22] to-[#01140e]',
    avatarGradient: 'from-emerald-500 to-teal-600',
    borderColor: 'border-emerald-400',
    ringColor: 'ring-emerald-400/40',
  },
  {
    name: 'purple',
    tileGradient: 'bg-gradient-to-br from-[#3b0764] via-[#240046] to-[#10002b]',
    avatarGradient: 'from-purple-600 to-violet-600',
    borderColor: 'border-purple-400',
    ringColor: 'ring-purple-400/40',
  },
  {
    name: 'teal',
    tileGradient: 'bg-gradient-to-br from-[#134e4a] via-[#042f2e] to-[#011a19]',
    avatarGradient: 'from-teal-500 to-cyan-600',
    borderColor: 'border-teal-400',
    ringColor: 'ring-teal-400/40',
  },
  {
    name: 'crimson',
    tileGradient: 'bg-gradient-to-br from-[#4c0519] via-[#2a040e] to-[#120106]',
    avatarGradient: 'from-rose-600 to-pink-600',
    borderColor: 'border-rose-400',
    ringColor: 'ring-rose-400/40',
  },
  {
    name: 'indigo',
    tileGradient: 'bg-gradient-to-br from-[#1e1b4b] via-[#100d33] to-[#07051a]',
    avatarGradient: 'from-indigo-600 to-blue-700',
    borderColor: 'border-indigo-400',
    ringColor: 'ring-indigo-400/40',
  },
  {
    name: 'ocean',
    tileGradient: 'bg-gradient-to-br from-[#083344] via-[#041d27] to-[#020e13]',
    avatarGradient: 'from-cyan-500 to-sky-600',
    borderColor: 'border-cyan-400',
    ringColor: 'ring-cyan-400/40',
  },
  {
    name: 'amber',
    tileGradient: 'bg-gradient-to-br from-[#451a03] via-[#2b1002] to-[#130701]',
    avatarGradient: 'from-amber-500 to-orange-600',
    borderColor: 'border-amber-400',
    ringColor: 'ring-amber-400/40',
  },
];

export const getParticipantTheme = (identifier = '') => {
  if (!identifier) return PARTICIPANT_THEMES[0];
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % PARTICIPANT_THEMES.length;
  return PARTICIPANT_THEMES[index];
};

export const ParticipantVideoTile = ({
  stream,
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
  onPin,
  fitMode,
}) => {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const hasVideo = stream && !isVideoMuted && stream.getVideoTracks?.().some((t) => t.enabled && t.readyState === 'live');
  const isHost = role === 'HOST' || role === 'host';
  const isCoHost = role === 'CO_HOST' || role === 'co-host';
  const resolvedFit = fitMode || (isScreenSharing ? 'contain' : 'cover');

  // Each user gets their own distinct, vibrant, clear theme based on their name!
  const theme = getParticipantTheme(name || (isLocal ? 'local_user' : 'remote_user'));

  return (
    <div
      onClick={onPin}
      className={`relative w-full h-full min-h-[140px] rounded-3xl overflow-hidden flex items-center justify-center transition-all duration-300 shadow-xl group border border-white/10 ${
        isPip ? 'bg-[#1e293b]' : theme.tileGradient
      } ${isHandRaised ? 'ring-2 ring-amber-400' : ''}`}
    >
      {/* Video Element (Real WebRTC MediaStream) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal} // Always mute local video element to avoid audio feedback
        className={`w-full h-full ${resolvedFit === 'contain' ? 'object-contain bg-black' : 'object-cover'} transition-opacity duration-300 ${
          hasVideo ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
        } ${isLocal && !isScreenSharing ? 'scale-x-[-1]' : ''}`} // Mirror local camera preview unless screen sharing
      />

      {/* Fallback Google Meet Circular Avatar when Camera is Off (Crystal Clear, Perfectly Concentric Round Circle) */}
      {!hasVideo && (
        <div className="flex flex-col items-center justify-center p-4 text-center animate-fadeIn select-none pointer-events-none">
          <UserAvatar
            user={{ name, profilePhoto: photo }}
            size={isPip ? 'xl' : '3xl'}
            customGradient={theme.avatarGradient}
            showStatus={false}
            className={`border-4 ${theme.borderColor || 'border-teal-400'} shadow-2xl`}
          />
        </div>
      )}

      {/* Top Left Badges: Host, Co-Host, Screen Sharing, Raised Hand */}
      <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10 flex-wrap pointer-events-none">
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

      {/* Top Right Badges: Network Quality & Microphone Status */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 pointer-events-none">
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

        {isAudioMuted && (
          <div
            className="w-7 h-7 rounded-full bg-[#1b72e8] flex items-center justify-center text-white shadow-md"
            title="Muted"
          >
            <MicOff className="w-3.5 h-3.5" />
          </div>
        )}
      </div>

      {/* Bottom Label Bar: Participant Name (Google Meet clean text or green pill for local) */}
      <div className="absolute bottom-3.5 left-4 z-10 pointer-events-none">
        {isPip || isLocal ? (
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-[#80e5a3] text-[#07381a] shadow-md">
            <Pin className="w-3 h-3 fill-current rotate-45" />
            <span>{name}</span>
          </div>
        ) : (
          <span className="text-sm font-medium text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tracking-wide">
            {name}
          </span>
        )}
      </div>
    </div>
  );
};

export default ParticipantVideoTile;
