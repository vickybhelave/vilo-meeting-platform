import React, { useState, useEffect, useRef, useMemo } from 'react';
import ParticipantVideoTile from './ParticipantVideoTile.jsx';
import {
  DESKTOP_CONFIGS,
  getRowConfiguration,
  calculateTileDimensions,
  getAvatarSizeForTileHeight,
} from '../utils/gridLayout.js';

export { DESKTOP_CONFIGS, getRowConfiguration, calculateTileDimensions, getAvatarSizeForTileHeight };

export const ParticipantGrid = ({
  localParticipant,
  remoteList = [],
  pinnedSocketId = null,
  onPin = null,
  activePresenter = null,
  handRaisedOrderMap = new Map(),
  participantReactions = new Map(),
  networkQuality = null,
  remoteQualityMap = new Map(),
  fitMode = null,
}) => {
  const containerRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 1200, height: 800 });

  // Dynamically observe container dimensions on resize, orientation change, or layout shift
  useEffect(() => {
    if (!containerRef.current) return;

    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setDimensions({ width: rect.width, height: rect.height });
        }
      }
    };

    updateDimensions();

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width, height });
        }
      }
    });

    observer.observe(containerRef.current);
    window.addEventListener('resize', updateDimensions);
    window.addEventListener('orientationchange', updateDimensions);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateDimensions);
      window.removeEventListener('orientationchange', updateDimensions);
    };
  }, []);

  // Combine all active participants (local user + remote participants)
  const allParticipants = useMemo(() => {
    const list = [];
    if (localParticipant) {
      list.push(localParticipant);
    }
    for (const r of remoteList) {
      list.push(r);
    }
    return list;
  }, [localParticipant, remoteList]);

  const count = allParticipants.length;

  // Determine pinned participant (if any)
  const pinnedParticipant = useMemo(() => {
    if (!pinnedSocketId) return null;
    return (
      allParticipants.find(
        (p) => p.socketId === pinnedSocketId || p.userId === pinnedSocketId
      ) || null
    );
  }, [pinnedSocketId, allParticipants]);

  // Gallery of unpinned participants (pinned participant is never duplicated in gallery)
  const unpinnedParticipants = useMemo(() => {
    if (!pinnedParticipant) return allParticipants;
    return allParticipants.filter(
      (p) =>
        p.socketId !== pinnedParticipant.socketId &&
        p.userId !== pinnedParticipant.userId
    );
  }, [allParticipants, pinnedParticipant]);

  // Helper to render a ParticipantVideoTile from participant object
  const renderTile = (p, index, isPinned = false, customAvatarSize = null) => {
    if (!p) return null;
    const isLocal = Boolean(p.isLocal);
    const sId = p.socketId || (isLocal ? 'local' : `p_${index}`);
    const uId = p.userId || p.user?.userId || sId;
    const name = p.name || p.user?.name || (isLocal ? 'You' : 'Participant');
    const photo =
      p.photo ||
      p.profilePhoto ||
      p.photoURL ||
      p.picture ||
      p.avatar ||
      p.user?.profilePhoto ||
      p.user?.photoURL ||
      p.user?.photo ||
      p.user?.picture ||
      p.user?.avatar ||
      '';
    const role = p.role || p.user?.role || 'attendee';
    const hasStreamVideo = Boolean(
      p.stream &&
      p.stream.getVideoTracks().some(
        (t) => t.readyState !== 'ended' && !t._isDummy && !t.label?.toLowerCase().includes('dummy')
      )
    );
    const isAudioMuted = isLocal
      ? Boolean(p.isAudioMuted)
      : (typeof p.audioEnabled === 'boolean' ? !p.audioEnabled : false);
    const isVideoMuted = isLocal
      ? Boolean(p.isVideoMuted)
      : (typeof p.videoEnabled === 'boolean' ? !p.videoEnabled : !hasStreamVideo);
    const isScreenSharing = Boolean(p.isScreenSharing);
    const isHandRaised = isLocal ? Boolean(p.isHandRaised) : Boolean(p.user?.isHandRaised);
    const handOrder = handRaisedOrderMap.get(sId);
    const quality = isLocal ? networkQuality : remoteQualityMap.get(sId);
    const connStatus = p.status || (isLocal ? 'connected' : (p.connectionStatus || 'connected'));

    return (
      <ParticipantVideoTile
        key={sId}
        participantId={uId}
        index={index}
        stream={p.stream}
        name={name}
        photo={photo}
        isLocal={isLocal}
        role={role}
        isAudioMuted={isAudioMuted}
        isVideoMuted={isVideoMuted}
        isScreenSharing={isScreenSharing}
        isHandRaised={isHandRaised}
        handRaisedOrder={handOrder}
        networkQuality={quality}
        isPinned={isPinned}
        onPin={() => onPin && onPin(isPinned ? null : sId)}
        fitMode={fitMode}
        connectionStatus={connStatus}
        avatarSize={customAvatarSize}
      />
    );
  };

  // ========================================================
  // UNPINNED DYNAMIC GRID: Automatic Layout Engine Hooks
  // (Must ALL be called unconditionally before ANY return statements)
  // ========================================================

  // Compute row configuration for current participant count and viewport
  const rowConfig = useMemo(() => {
    return getRowConfiguration(count, dimensions.width, dimensions.height);
  }, [count, dimensions.width, dimensions.height]);

  // Compute adaptive gap: slightly tighter on mobile/high participant counts
  const responsiveGap = useMemo(() => {
    if (dimensions.width < 640) return 8;
    if (count >= 10) return 10;
    return 12;
  }, [dimensions.width, count]);

  // Compute exact tile and grid dimensions to avoid any overflow or scrollbars
  const tileDimensions = useMemo(() => {
    return calculateTileDimensions({
      containerWidth: dimensions.width,
      containerHeight: dimensions.height,
      rowConfig,
      targetAspectRatio: 16 / 9,
      gap: responsiveGap,
      padding: dimensions.width < 640 ? 6 : 12,
    });
  }, [dimensions.width, dimensions.height, rowConfig, responsiveGap]);

  // Compute avatar size matching calculated tile height
  const dynamicAvatarSize = useMemo(() => {
    return getAvatarSizeForTileHeight(tileDimensions.tileHeight);
  }, [tileDimensions.tileHeight]);

  // Group participants into rows according to rowConfig
  const rows = useMemo(() => {
    const list = [];
    let idx = 0;
    for (let r = 0; r < rowConfig.length; r++) {
      const countInRow = rowConfig[r];
      const slice = allParticipants.slice(idx, idx + countInRow);
      list.push({
        rowIndex: r,
        startIndex: idx,
        participants: slice,
      });
      idx += countInRow;
    }
    return list;
  }, [allParticipants, rowConfig]);

  // ========================================================
  // CONDITIONAL RENDERS (Executed strictly after all hooks)
  // ========================================================

  // 1. Empty state fallback (should rarely trigger when localParticipant is present)
  if (count === 0) {
    return (
      <div
        ref={containerRef}
        className="w-full h-full flex flex-col items-center justify-center p-4 text-slate-400 gap-3"
      >
        <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-medium">Connecting to meeting...</span>
      </div>
    );
  }

  // 2. PINNED PARTICIPANT LAYOUT (Stage + Non-Duplicated Gallery)
  // The pinned participant is rendered prominently as the largest tile ("sabse bada dikhna chahiye")
  if (pinnedParticipant) {
    return (
      <div
        ref={containerRef}
        className="w-full h-full flex flex-col lg:flex-row gap-3 sm:gap-4 p-2 sm:p-3 overflow-hidden min-h-0 select-none"
      >
        {/* Main Pinned Stage Tile - Takes the primary spotlight area */}
        <div className="flex-1 h-full min-w-0 min-h-0 flex items-center justify-center relative">
          <div className="w-full h-full max-w-full max-h-full flex items-center justify-center">
            <div className="w-full h-full max-h-[88vh] aspect-video flex items-center justify-center">
              {renderTile(pinnedParticipant, 0, true, '4xl')}
            </div>
          </div>
        </div>

        {/* Gallery Strip of Remaining Participants */}
        {unpinnedParticipants.length > 0 && (
          <aside className="w-full lg:w-72 xl:w-80 shrink-0 flex flex-row lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto max-h-[26vh] lg:max-h-full p-2 bg-slate-950/60 rounded-2xl sm:rounded-3xl border border-white/10 backdrop-blur-xl shadow-2xl">
            <div className="hidden lg:flex items-center justify-between px-2 pb-1 border-b border-white/5 shrink-0">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Participants ({unpinnedParticipants.length})
              </span>
              <span className="text-[10px] text-indigo-400 font-medium">
                Click pin to switch
              </span>
            </div>

            <div className="flex flex-row lg:flex-col gap-3 flex-1 min-h-0">
              {unpinnedParticipants.map((p, idx) => (
                <div
                  key={p.socketId || idx}
                  className="w-48 sm:w-56 lg:w-full aspect-video shrink-0 rounded-2xl overflow-hidden shadow-lg transition-transform duration-200 hover:scale-[1.02]"
                >
                  {renderTile(p, idx + 1, false, 'lg')}
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex items-center justify-center p-1 sm:p-2 md:p-3 overflow-hidden relative select-none"
    >
      <div
        className="flex flex-col items-center justify-center transition-all duration-300 max-w-full max-h-full"
        style={{
          width: `${tileDimensions.gridWidth}px`,
          height: `${tileDimensions.gridHeight}px`,
          gap: `${tileDimensions.gap}px`,
        }}
      >
        {rows.map((row) => (
          <div
            key={`grid-row-${row.rowIndex}`}
            className="flex flex-row items-center justify-center transition-all duration-300 w-full"
            style={{
              height: `${tileDimensions.tileHeight}px`,
              gap: `${tileDimensions.gap}px`,
            }}
          >
            {row.participants.map((p, pIdx) => {
              const overallIndex = row.startIndex + pIdx;
              return (
                <div
                  key={p.socketId || `tile-${overallIndex}`}
                  className="flex items-center justify-center transition-all duration-300 shrink-0"
                  style={{
                    width: `${tileDimensions.tileWidth}px`,
                    height: `${tileDimensions.tileHeight}px`,
                    maxWidth: '100%',
                    maxHeight: '100%',
                  }}
                >
                  {renderTile(p, overallIndex, false, dynamicAvatarSize)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ParticipantGrid;
