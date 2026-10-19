import React, { useRef, useEffect } from 'react';
import { Mic, MicOff, VideoOff, Crown, ShieldCheck, Hand, Monitor } from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';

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
  isPinned = false,
  onPin,
}) => {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const hasVideo = stream && !isVideoMuted && stream.getVideoTracks?.().some((t) => t.enabled && t.readyState === 'live');
  const isHost = role === 'host';
  const isCoHost = role === 'co-host';

  return (
    <div
      onClick={onPin}
      className={`relative w-full h-full min-h-[220px] bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden flex items-center justify-center transition-all duration-300 shadow-md group ${
        isHandRaised ? 'ring-2 ring-amber-400' : ''
      }`}
    >
      {/* Video Element (Real WebRTC MediaStream) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal} // Always mute local video element to avoid audio feedback
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          hasVideo ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
        } ${isLocal && !isScreenSharing ? 'scale-x-[-1]' : ''}`} // Mirror local camera preview unless screen sharing
      />

      {/* Fallback Avatar when Camera is Off */}
      {!hasVideo && (
        <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 animate-fadeIn">
          <UserAvatar
            user={{ name, profilePhoto: photo }}
            size="xl"
            showStatus={false}
          />
          <div>
            <p className="text-sm font-semibold text-white truncate max-w-[180px]">
              {name} {isLocal && '(You)'}
            </p>
            <span className="text-[11px] text-slate-400 flex items-center justify-center gap-1 mt-0.5">
              <VideoOff className="w-3 h-3 text-slate-400" />
              <span>Camera Off</span>
            </span>
          </div>
        </div>
      )}

      {/* Top Left Badges: Host, Co-Host, Screen Sharing, Raised Hand */}
      <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10 flex-wrap">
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
          <span className="bg-amber-400 text-slate-950 font-bold text-[11px] px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-md animate-bounce">
            <Hand className="w-3.5 h-3.5" />
            <span>Raised Hand</span>
          </span>
        )}
      </div>

      {/* Bottom Label Bar: Participant Name + Mic State */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
        <div className="bg-slate-950/75 backdrop-blur-md border border-slate-800/80 rounded-xl px-2.5 py-1 text-xs text-white font-medium flex items-center gap-2 max-w-[75%] shadow-sm">
          <span className="truncate">
            {name} {isLocal && '(You)'}
          </span>
        </div>

        {/* Microphone state badge */}
        <div
          className={`p-1.5 rounded-xl backdrop-blur-md shadow-sm ${
            isAudioMuted
              ? 'bg-rose-600/90 text-white'
              : 'bg-slate-950/75 text-emerald-400 border border-slate-800/80'
          }`}
          title={isAudioMuted ? 'Muted' : 'Microphone Active'}
        >
          {isAudioMuted ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
        </div>
      </div>
    </div>
  );
};

export default ParticipantVideoTile;
