import React from 'react';
import { X, Smile, Sparkles, Heart, ThumbsUp, PartyPopper } from 'lucide-react';

export const InMeetingReactionsDrawer = ({
  isOpen,
  onClose,
  onSendReaction,
  recentReactions = [],
  userName = 'You',
}) => {
  if (!isOpen) return null;

  const reactionEmojis = [
    { emoji: '❤️', label: 'Love', desc: 'Heart and appreciation' },
    { emoji: '😂', label: 'Joy', desc: 'Laugh out loud' },
    { emoji: '😍', label: 'Adore', desc: 'Heart eyes and affection' },
    { emoji: '👏', label: 'Applause', desc: 'Give a round of applause' },
    { emoji: '🔥', label: 'Lit', desc: 'Fire and excitement' },
    { emoji: '🎉', label: 'Celebrate', desc: 'Party and celebration' },
    { emoji: '👍', label: 'Thumbs Up', desc: 'Agreement or approval' },
    { emoji: '😮', label: 'Surprise', desc: 'Amazed or astonished' },
    { emoji: '🤔', label: 'Thinking', desc: 'Thinking or contemplating' },
  ];

  const lastTapRef = React.useRef({ time: 0, emoji: null });

  const handleEmojiPress = (emoji) => {
    // Single reaction only - double tap burst disabled
    if (onSendReaction) onSendReaction(emoji, false, 1);
  };

  return (
    <aside className="fixed inset-0 z-50 sm:static sm:inset-auto sm:z-40 w-full sm:w-80 md:w-96 sm:my-3 sm:mr-3 bg-[#1e1f20] border-0 sm:border border-white/10 rounded-none sm:rounded-3xl flex flex-col justify-between h-full sm:h-[calc(100%-1.5rem)] animate-fadeIn overflow-hidden shadow-2xl shrink-0 font-sans pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Smile className="w-4 h-4 text-indigo-400" />
          <h3 className="font-bold text-sm text-white">Live Reactions</h3>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Quick Reaction Grid */}
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2 px-1">
            Tap to React
          </span>
          <div className="grid grid-cols-4 gap-2.5">
            {reactionEmojis.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => handleEmojiPress(r.emoji)}
                className="p-3 bg-slate-800/80 hover:bg-slate-700/80 active:scale-95 border border-slate-700/60 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer shadow-sm hover:shadow-indigo-500/10"
                title={`${r.label}: ${r.desc}`}
              >
                <span className="text-3xl group-hover:scale-125 transition-transform duration-200">
                  {r.emoji}
                </span>
                <span className="text-[10px] font-semibold text-slate-300 group-hover:text-white">
                  {r.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Rapid Burst Buttons */}
        <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Celebration Bursts</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Send a synchronized burst of reactions across everyone’s screens simultaneously.
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSendReaction && onSendReaction('🎉', false, 1)}
              className="py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <PartyPopper className="w-3.5 h-3.5" />
              <span>Party Popper</span>
            </button>

            <button
              type="button"
              onClick={() => onSendReaction && onSendReaction('❤️', false, 1)}
              className="py-2 px-3 rounded-xl bg-gradient-to-r from-rose-500/20 to-pink-500/20 hover:from-rose-500/30 hover:to-pink-500/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>Heart</span>
            </button>

            <button
              type="button"
              onClick={() => onSendReaction && onSendReaction('🔥', false, 1)}
              className="py-2 px-3 rounded-xl bg-gradient-to-r from-orange-500/20 to-red-500/20 hover:from-orange-500/30 hover:to-red-500/30 text-orange-300 border border-orange-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <span className="text-sm">🔥</span>
              <span>Fire</span>
            </button>

            <button
              type="button"
              onClick={() => onSendReaction && onSendReaction('👏', false, 1)}
              className="py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <span className="text-sm">👏</span>
              <span>Applause</span>
            </button>
          </div>
        </div>

        {/* Live Reaction Feed */}
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2 px-1">
            Recent Room Activity
          </span>

          {recentReactions.length === 0 ? (
            <div className="p-6 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-2xl">
              <Smile className="w-6 h-6 mx-auto mb-1.5 text-slate-600" />
              <p className="font-medium text-slate-400">No reactions yet</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Tap any emoji above to share how you feel!
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {recentReactions.slice(-8).reverse().map((r, i) => (
                <div
                  key={r.id || i}
                  className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/40 flex items-center justify-between text-xs animate-fadeIn"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{r.reaction}</span>
                    <span className="font-semibold text-slate-200 truncate max-w-[150px]">
                      {r.userName || 'Participant'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 bg-slate-900/60 px-2 py-0.5 rounded-md">
                    Just now
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="p-3 border-t border-slate-800 text-center text-[11px] text-slate-500 bg-slate-950/40">
        Reactions display over participant video tiles in real-time
      </div>
    </aside>
  );
};

export default InMeetingReactionsDrawer;
