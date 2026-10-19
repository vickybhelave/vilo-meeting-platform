import React, { useState, useEffect } from 'react';
import { Video, Copy, Check, ShieldCheck, Wifi, WifiOff, Clock } from 'lucide-react';

export const MeetingTopBar = ({
  title = 'Live Meeting',
  meetingId = '',
  connectionStatus = 'connected', // 'connecting' | 'connected' | 'reconnecting' | 'failed'
  onCopyLink,
  copiedLink,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (totalSec) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusBadge = () => {
    switch (connectionStatus) {
      case 'connected':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Connected</span>
          </span>
        );
      case 'connecting':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-950/80 text-indigo-400 border border-indigo-800 animate-pulse">
            <Wifi className="w-3 h-3 animate-spin" />
            <span>Connecting...</span>
          </span>
        );
      case 'reconnecting':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-950/80 text-amber-400 border border-amber-800">
            <Wifi className="w-3 h-3 animate-pulse" />
            <span>Reconnecting...</span>
          </span>
        );
      case 'failed':
      default:
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-950/80 text-rose-400 border border-rose-800">
            <WifiOff className="w-3 h-3" />
            <span>Connection Failed</span>
          </span>
        );
    }
  };

  return (
    <header className="relative z-30 px-4 py-3 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/80 flex items-center justify-between gap-4">
      {/* Title & Meeting ID */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shrink-0 shadow-md">
          <Video className="w-4 h-4" />
        </div>

        <div className="min-w-0">
          <h2 className="text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md">
            {title}
          </h2>
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className="font-mono text-indigo-400 font-semibold">{meetingId}</span>
            <span>•</span>
            <button
              onClick={onCopyLink}
              className="hover:text-white flex items-center gap-1 transition cursor-pointer"
              title="Copy Meeting URL"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Connection Status & Timer */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1 rounded-xl">
          <Clock className="w-3.5 h-3.5 text-indigo-400" />
          <span className="font-mono font-medium">{formatTimer(elapsedSeconds)}</span>
        </div>

        {getStatusBadge()}
      </div>
    </header>
  );
};

export default MeetingTopBar;
