import React, { useState, useEffect, useRef } from 'react';
import { Globe, Settings, X, Volume2, Languages, Type } from 'lucide-react';

export const LiveCaptionsOverlay = ({
  isEnabled = false,
  onClose,
  captions = [], // [{ id, speakerName, text, language, timestamp }]
  interimText = '',
  currentSpeaker = '',
  selectedLanguage = 'en-US',
  onLanguageChange,
}) => {
  const [fontSize, setFontSize] = useState('medium'); // 'small' | 'medium' | 'large'
  const [showSettings, setShowSettings] = useState(false);
  const containerRef = useRef(null);

  // Auto-scroll to bottom of captions
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [captions, interimText]);

  if (!isEnabled) return null;

  const fontSizes = {
    small: 'text-xs sm:text-sm',
    medium: 'text-sm sm:text-base',
    large: 'text-base sm:text-lg font-medium',
  };

  const recentCaptions = (captions || []).slice(-3);
  const hasContent = recentCaptions.length > 0 || interimText;

  return (
    <div className="absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 z-30 w-full max-w-2xl px-4 pointer-events-none select-none">
      <div className="pointer-events-auto bg-[#1e1f20]/95 backdrop-blur-md border border-white/10 rounded-2xl p-3 sm:p-4 shadow-2xl text-white transition-all duration-200">
        {/* Caption Header / Settings Row */}
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-semibold text-slate-200">Live Captions</span>
            <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-white/10">
              {selectedLanguage === 'hi-IN' ? 'हिन्दी (Hindi)' : 'English (US)'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Language Selector */}
            <div className="relative">
              <select
                value={selectedLanguage}
                onChange={(e) => onLanguageChange?.(e.target.value)}
                className="bg-[#28292a] border border-white/10 rounded-lg px-2 py-0.5 text-[11px] text-slate-300 hover:text-white cursor-pointer focus:outline-none"
                title="Select Caption Language"
              >
                <option value="en-US">English (US)</option>
                <option value="hi-IN">हिन्दी (Hindi)</option>
              </select>
            </div>

            {/* Font Size Toggle */}
            <button
              type="button"
              onClick={() => {
                const nextSize = fontSize === 'small' ? 'medium' : fontSize === 'medium' ? 'large' : 'small';
                setFontSize(nextSize);
              }}
              className="px-2 py-0.5 rounded-lg bg-[#28292a] hover:bg-[#3c4043] border border-white/10 text-[11px] text-slate-300 hover:text-white transition cursor-pointer"
              title="Adjust Font Size"
            >
              {fontSize.toUpperCase()[0]}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition cursor-pointer"
              title="Turn off captions"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Subtitle Content */}
        <div
          ref={containerRef}
          className={`max-h-28 overflow-y-auto space-y-1.5 ${fontSizes[fontSize]} leading-relaxed`}
        >
          {!hasContent ? (
            <p className="text-slate-400 italic text-xs">
              Listening for speech... Captions will appear here in real time.
            </p>
          ) : (
            <>
              {recentCaptions.map((cap) => (
                <p key={cap.id} className="text-slate-100">
                  <span className="font-bold text-indigo-400 mr-1.5">
                    {cap.speakerName || 'Speaker'}:
                  </span>
                  <span>{cap.text}</span>
                </p>
              ))}

              {interimText && (
                <p className="text-slate-300 italic">
                  <span className="font-semibold text-indigo-300 mr-1.5">
                    {currentSpeaker || 'Speaking'}:
                  </span>
                  <span className="opacity-90">{interimText}...</span>
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveCaptionsOverlay;
