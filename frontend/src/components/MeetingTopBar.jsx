import React, { useState, useEffect, useRef } from 'react';
import { Info, Check, Hand, Users, LayoutGrid, ChevronDown } from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';

export const MeetingTopBar = ({
  title = 'Meeting',
  meetingId = '',
  onCopyLink,
  copiedLink,
  handRaisedQueue = [], // Array of { socketId, isLocal, name, photo, role, order, handRaisedAt }
  onLowerHand,
  onLowerAllHands,
  onToggleLocalHand,
  canModerate = false,
  participantsCount = 1,
  onToggleParticipants,
  onToggleHostControls,
  hostControlsOpen = false,
  isRecording = false,
  activeBreakoutName = '',
}) => {
  const [currentTime, setCurrentTime] = useState(() => {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  });

  const [queueOpen, setQueueOpen] = useState(false);
  const queueRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (queueRef.current && !queueRef.current.contains(e.target)) {
        setQueueOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const totalRaised = handRaisedQueue.length;
  const firstRaised = totalRaised > 0 ? handRaisedQueue[0] : null;

  return (
    <header className="px-3 sm:px-6 py-2 sm:py-2.5 bg-[#121314] flex items-center justify-between gap-2 sm:gap-4 select-none z-30 shrink-0">
      {/* Left: Time | Title ⓘ (Google Meet style) */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 text-xs sm:text-sm min-w-0">
        <span className="font-semibold text-white/90 shrink-0">
          {currentTime}
        </span>
        <span className="text-slate-600 font-normal">|</span>
        <span className="font-medium text-white truncate max-w-[85px] xs:max-w-[140px] sm:max-w-md">
          {title}
        </span>
        {meetingId && meetingId !== title && (
          <span className="text-xs text-slate-400 font-mono hidden md:inline">
            ({meetingId})
          </span>
        )}
        <button
          type="button"
          onClick={onCopyLink}
          className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer ml-0.5"
          title={copiedLink ? 'Meeting link copied!' : 'Copy meeting info'}
        >
          {copiedLink ? (
            <Check className="w-4 h-4 text-emerald-400" />
          ) : (
            <Info className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Right: Recording Badge, Breakout Room Badge, Layout Button, Hand Raised Pill, Participants Count */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* REC Recording Status Badge */}
        {isRecording && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/20 border border-rose-500/40 text-rose-300 shadow-sm animate-pulse">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span>REC</span>
          </div>
        )}

        {/* Active Breakout Room Indicator */}
        {activeBreakoutName && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/20 border border-purple-500/30 text-purple-300">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
            <span className="truncate max-w-[120px]">{activeBreakoutName}</span>
          </div>
        )}

        {/* Host Controls & Security Button (4-square LayoutGrid icon - Only visible to Host / Co-Host) */}
        {canModerate && (
          <button
            type="button"
            onClick={onToggleHostControls}
            className={`p-1.5 rounded-full transition cursor-pointer flex items-center justify-center ${
              hostControlsOpen
                ? 'bg-[#a8c7fa] text-[#041e49] ring-2 ring-indigo-400/40 shadow-sm'
                : 'hover:bg-white/10 text-slate-300 hover:text-white'
            }`}
            title="Host Controls & Security"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        )}

        {/* Hand Raised Green Pill Button with Order & Count (e.g. ✋ 1. paurnima bhelave (+2)) */}
        {totalRaised > 0 && (
          <div className="relative" ref={queueRef}>
            <button
              type="button"
              onClick={() => setQueueOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#80e5a3] hover:bg-[#6fd693] active:scale-95 text-[#07381a] shadow-sm animate-fadeIn transition cursor-pointer"
              title="Click to view all raised hands in order"
            >
              <div className="w-5 h-5 rounded-full bg-[#07381a] text-[#80e5a3] flex items-center justify-center shrink-0">
                <Hand className="w-3 h-3 fill-current" />
              </div>

              {/* Display: 1. Name (+count) */}
              <span className="truncate max-w-[60px] xs:max-w-[110px] sm:max-w-[170px]">
                1. {firstRaised?.name}
                {totalRaised > 1 ? ` (+${totalRaised - 1})` : ''}
              </span>

              <ChevronDown
                className={`w-3 h-3 text-[#07381a] transition-transform duration-200 ${
                  queueOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Hand Raised Queue Popover Dropdown (FIFO: #1 is at top, #2, #3...) */}
            {queueOpen && (
              <div className="absolute top-full mt-2 right-0 z-50 w-[calc(100vw-24px)] max-w-xs sm:w-80 bg-[#1e1f20] border border-white/10 rounded-2xl shadow-2xl p-3 animate-fadeIn text-left">
                {/* Popover Header */}
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-[#80e5a3] text-[#07381a] flex items-center justify-center">
                      <Hand className="w-3 h-3 fill-current" />
                    </div>
                    <span className="text-xs font-bold text-white">
                      Raised Hands ({totalRaised})
                    </span>
                  </div>

                  {canModerate && totalRaised > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onLowerAllHands?.();
                        setQueueOpen(false);
                      }}
                      className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 px-2 py-0.5 rounded-lg hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      Lower all
                    </button>
                  )}
                </div>

                {/* Ordered Queue List (1st person who raised hand is at the top) */}
                <div className="max-h-64 overflow-y-auto space-y-1.5 custom-scrollbar pr-0.5">
                  {handRaisedQueue.map((item) => (
                    <div
                      key={item.socketId || item.name}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/5 hover:bg-white/10 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Queue Order Number (#1, #2, #3...) */}
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                            item.order === 1
                              ? 'bg-[#80e5a3] text-[#07381a] ring-2 ring-[#80e5a3]/40'
                              : 'bg-[#28292a] text-slate-300 border border-white/10'
                          }`}
                        >
                          {item.order}
                        </div>

                        <UserAvatar
                          user={{ name: item.name, profilePhoto: item.photo }}
                          size="xs"
                          showStatus={false}
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate max-w-[110px] sm:max-w-[130px]">
                              {item.name}
                            </span>
                            {item.isLocal && (
                              <span className="text-[10px] text-slate-400 font-normal">(You)</span>
                            )}
                          </div>
                          {item.order === 1 ? (
                            <span className="text-[10px] text-[#80e5a3] font-bold">
                              1st (First to raise hand)
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">
                              #{item.order} in queue
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Lower Hand Action Button */}
                      {(canModerate || item.isLocal) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (item.isLocal) {
                              onToggleLocalHand?.();
                            } else {
                              onLowerHand?.(item.socketId);
                            }
                          }}
                          className="text-[11px] font-semibold text-slate-300 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer shrink-0"
                          title="Lower hand"
                        >
                          Lower
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Participants Pill (e.g. 👥 2) */}
        <button
          type="button"
          onClick={onToggleParticipants}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#28292a] hover:bg-[#333538] text-white border border-white/5 transition cursor-pointer"
          title="Participants"
        >
          <Users className="w-3.5 h-3.5 text-slate-300" />
          <span>{participantsCount}</span>
        </button>
      </div>
    </header>
  );
};

export default MeetingTopBar;
