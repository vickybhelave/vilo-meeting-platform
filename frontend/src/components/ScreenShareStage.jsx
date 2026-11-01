import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Monitor,
  Maximize2,
  Minimize2,
  X,
  Square,
  Users,
  ChevronRight,
  ChevronLeft,
  Crown,
  ShieldCheck,
} from 'lucide-react';

export const ScreenShareStage = ({
  stream,
  presenterName = 'Participant',
  presenterPhoto = '',
  isLocal = false,
  role = 'PARTICIPANT',
  onStopScreenShare,
  isSidebarOpen = true,
  onToggleSidebar,
  participantsCount = 1,
}) => {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const hideControlsTimerRef = useRef(null);

  // Attach real MediaStream to video element
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      if (isLocal) {
        videoRef.current.muted = true;
        videoRef.current.defaultMuted = true;
        videoRef.current.volume = 0;
      }
    }
  }, [stream, isLocal]);

  // Handle Fullscreen Toggle (both CSS overlay and browser Fullscreen API)
  const toggleFullscreen = useCallback(async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (containerRef.current?.requestFullscreen && !document.fullscreenElement) {
          await containerRef.current.requestFullscreen();
        }
      } catch (err) {
        // Fallback to React fixed overlay if browser full-screen permission is denied
        console.warn('Native fullscreen notice:', err.message);
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch (err) {
        console.warn('Exit fullscreen notice:', err.message);
      }
    }
  }, [isFullscreen]);

  // Handle ESC key or fullscreenchange event
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // Auto-hide controls in fullscreen after inactivity
  const handleMouseMove = () => {
    setShowControls(true);
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    if (isFullscreen) {
      hideControlsTimerRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
  };

  const isHost = role === 'HOST' || role === 'host';
  const isCoHost = role === 'CO_HOST' || role === 'co-host';

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className={`relative flex flex-col justify-between overflow-hidden transition-all duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-50 bg-black w-screen h-screen'
          : 'flex-1 h-full min-w-0 bg-slate-950 rounded-3xl border border-slate-800/80 shadow-2xl'
      }`}
    >
      {/* Top Header Bar on Presentation Stage */}
      <div
        className={`absolute top-0 left-0 right-0 z-20 p-3 sm:p-4 flex items-center justify-between gap-3 bg-gradient-to-b from-slate-950/90 via-slate-950/60 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Presenter identity badge */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-700/80 text-white text-xs font-semibold shadow-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <Monitor className="w-3.5 h-3.5 text-emerald-400" />
            <span className="truncate max-w-[200px] sm:max-w-xs">
              {isLocal ? 'You are presenting' : `${presenterName} is presenting`}
            </span>
            {isHost && (
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] px-1.5 py-0.2 rounded font-bold uppercase ml-1">
                Host
              </span>
            )}
            {isCoHost && (
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-[10px] px-1.5 py-0.2 rounded font-bold uppercase ml-1">
                Co-Host
              </span>
            )}
          </div>

          {/* If Local User is Presenting: Quick Stop Button */}
          {isLocal && onStopScreenShare && (
            <button
              type="button"
              onClick={onStopScreenShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-md shadow-rose-600/30 cursor-pointer active:scale-95"
              title="Stop sharing your screen"
            >
              <Square className="w-3 h-3 fill-white" />
              <span>Stop Presenting</span>
            </button>
          )}
        </div>

        {/* Action Controls: Fullscreen & Sidebar Toggle */}
        <div className="flex items-center gap-2">
          {/* Toggle Right Participants Sidebar (when not in full screen) */}
          {!isFullscreen && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                isSidebarOpen
                  ? 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-slate-700/80 shadow-md'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-500 shadow-md shadow-indigo-600/20'
              }`}
              title={isSidebarOpen ? 'Hide right participants' : 'Show right participants'}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {isSidebarOpen ? 'Hide Gallery' : `Show Gallery (${participantsCount})`}
              </span>
              {isSidebarOpen ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* Full Screen Toggle Button (Maximizes presentation to 100%) */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-white text-xs font-bold transition shadow-md cursor-pointer hover:border-slate-500 active:scale-95"
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Enter Full Screen (Maximize)'}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Full Screen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Video Screen Container - Uses object-contain so NO CROPPING or cutoff occurs */}
      <div
        onDoubleClick={toggleFullscreen}
        className="w-full h-full flex items-center justify-center bg-slate-950 cursor-pointer overflow-hidden relative select-none"
        title="Double click to toggle full screen"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className="w-full h-full object-contain max-h-full max-w-full"
        />

        {/* Watermark / Hint when hovering in normal mode */}
        <div className="absolute bottom-3 left-4 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity text-[11px] text-slate-500 bg-slate-950/60 px-2 py-1 rounded-md backdrop-blur-sm">
          Double-click to toggle Fullscreen
        </div>
      </div>

      {/* Fullscreen Floating Exit Pill */}
      {isFullscreen && (
        <div
          className={`absolute bottom-6 left-1/2 -translate-x-1/2 z-30 transition-opacity duration-300 ${
            showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-3 bg-slate-950/90 border border-slate-800 backdrop-blur-xl px-4 py-2.5 rounded-2xl shadow-2xl">
            <span className="text-xs text-slate-300 font-medium">
              Viewing <strong className="text-white">{presenterName}</strong>'s presentation
            </span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Exit Fullscreen</span>
            </button>
            {isLocal && onStopScreenShare && (
              <button
                type="button"
                onClick={onStopScreenShare}
                className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Square className="w-3 h-3 fill-white" />
                <span>Stop Sharing</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScreenShareStage;
