import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Globe, X, Type, Check, ChevronDown } from 'lucide-react';

const SUPPORTED_LANGUAGES = [
  { code: 'en-US', label: 'English (US)', short: 'EN' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)', short: 'HI' },
];

export const LiveCaptionsOverlay = ({
  isEnabled = false,
  onClose,
  captions = [], // [{ id, speakerName, text, language, isFinal, timestamp }]
  interimText = '',
  currentSpeaker = '',
  selectedLanguage = 'en-US',
  onLanguageChange,
}) => {
  const [fontSize, setFontSize] = useState('medium'); // 'small' | 'medium' | 'large'
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [activeSubtitle, setActiveSubtitle] = useState(null);
  const [previousSubtitle, setPreviousSubtitle] = useState(null);
  const [isFadedOut, setIsFadedOut] = useState(false);
  const [showActivatedToast, setShowActivatedToast] = useState(false);

  const silenceTimeoutRef = useRef(null);
  const menuRef = useRef(null);
  const lastProcessedFinalTextRef = useRef('');
  const lastProcessedIdRef = useRef('');

  // 1. Brief confirmation pill when captions are first enabled (like Netflix / Apple TV)
  useEffect(() => {
    if (isEnabled) {
      setShowActivatedToast(true);
      const toastTimer = setTimeout(() => {
        setShowActivatedToast(false);
      }, 2400);
      return () => clearTimeout(toastTimer);
    } else {
      setShowActivatedToast(false);
      setActiveSubtitle(null);
      setPreviousSubtitle(null);
      setIsFadedOut(false);
    }
  }, [isEnabled]);

  // 2. Synchronize speech recognition & socket captions into movie-style subtitle stream
  useEffect(() => {
    if (!isEnabled) return;

    // A) Local interim speech is currently active
    if (interimText && interimText.trim()) {
      const cleanInterim = interimText.trim();
      setIsFadedOut(false);

      setActiveSubtitle({
        id: 'local_interim',
        speakerName: currentSpeaker || 'You',
        text: cleanInterim,
        isInterim: true,
        timestamp: Date.now(),
      });

      // Reset silence auto-fade timer
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }
      silenceTimeoutRef.current = setTimeout(() => {
        setIsFadedOut(true);
      }, 6000);
      return;
    }

    // B) Check latest broadcast caption (final or remote)
    if (captions && captions.length > 0) {
      const latest = captions[captions.length - 1];
      if (!latest || !latest.text || !latest.text.trim()) return;

      const cleanText = latest.text.trim();

      // Avoid repeating the exact same finalized sentence multiple times
      if (
        latest.id === lastProcessedIdRef.current ||
        (cleanText === lastProcessedFinalTextRef.current && Date.now() - (latest.timestamp || 0) > 8000)
      ) {
        return;
      }

      lastProcessedIdRef.current = latest.id || String(Date.now());
      lastProcessedFinalTextRef.current = cleanText;

      setIsFadedOut(false);

      setActiveSubtitle((current) => {
        // If current was a distinct completed sentence, shift it to previousSubtitle for natural 2-line flow
        if (current && !current.isInterim && current.text !== cleanText) {
          setPreviousSubtitle({
            ...current,
          });
        }
        return {
          id: latest.id || String(Date.now()),
          speakerName: latest.speakerName || 'Speaker',
          text: cleanText,
          isInterim: latest.isFinal === false,
          timestamp: latest.timestamp || Date.now(),
        };
      });

      // Reset silence auto-fade timer (fade after 5 seconds of silence)
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }
      silenceTimeoutRef.current = setTimeout(() => {
        setIsFadedOut(true);
        // Clean previous subtitle after silence
        setPreviousSubtitle(null);
      }, 5000);
    }
  }, [isEnabled, interimText, captions, currentSpeaker]);

  // Clean up silence timer on unmount
  useEffect(() => {
    return () => {
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }
    };
  }, []);

  // Close language menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowLangMenu(false);
      }
    };
    if (showLangMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showLangMenu]);

  if (!isEnabled) return null;

  const fontSizes = {
    small: 'text-xs sm:text-sm',
    medium: 'text-sm sm:text-base md:text-[17px]',
    large: 'text-base sm:text-lg md:text-xl',
  };

  const currentLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === selectedLanguage) || SUPPORTED_LANGUAGES[0];

  const hasVisibleSubtitle = !isFadedOut && activeSubtitle && activeSubtitle.text;

  return (
    <div
      className="absolute bottom-4 sm:bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 z-30 w-full max-w-4xl px-4 pointer-events-none select-none flex flex-col items-center justify-end"
      aria-live="polite"
    >
      {/* 1. Brief Activation Toast (Displays for 2.4s when user enables CC) */}
      {showActivatedToast && !hasVisibleSubtitle && (
        <div className="pointer-events-auto mb-2 animate-fadeIn bg-black/80 backdrop-blur-md border border-white/15 px-3.5 py-1.5 rounded-full shadow-2xl flex items-center gap-2 text-xs text-slate-200">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold text-white">Live Subtitles Active</span>
          <span className="text-white/40">•</span>
          <span className="text-amber-300 font-medium">{currentLangObj.label}</span>
        </div>
      )}

      {/* 2. Professional Cinema-Grade Movie Subtitle Area */}
      {hasVisibleSubtitle && (
        <div
          className={`pointer-events-auto relative group max-w-[94vw] sm:max-w-2xl md:max-w-3xl transition-all duration-300 ease-out flex flex-col items-center ${
            isFadedOut ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Discreet Hover Control Bar (Hidden by default; appears only when mouse hovers over subtitle) */}
          <div className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 mb-1.5 flex items-center gap-1.5 bg-black/85 backdrop-blur-md border border-white/15 px-2.5 py-1 rounded-full shadow-xl text-xs text-slate-300">
            {/* Language Selector Dropdown Toggle */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setShowLangMenu(!showLangMenu)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-white/15 text-slate-200 hover:text-white transition cursor-pointer text-[11px] font-medium"
                title="Change subtitle language"
              >
                <Globe className="w-3 h-3 text-amber-400" />
                <span>{currentLangObj.short}</span>
                <ChevronDown className="w-2.5 h-2.5 opacity-60" />
              </button>

              {/* Compact Language Dropdown Menu */}
              {showLangMenu && (
                <div className="absolute bottom-full mb-2 left-0 w-36 bg-[#1e1f20] border border-white/15 rounded-xl p-1 shadow-2xl z-50 text-xs animate-fadeIn">
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/10 mb-1">
                    Language
                  </div>
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        onLanguageChange?.(lang.code);
                        setShowLangMenu(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer text-xs ${
                        selectedLanguage === lang.code
                          ? 'bg-amber-500/20 text-amber-300 font-semibold'
                          : 'hover:bg-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <span>{lang.label}</span>
                      {selectedLanguage === lang.code && <Check className="w-3 h-3 text-amber-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-[1px] h-3 bg-white/20" />

            {/* Font Size Cycle (S / M / L) */}
            <button
              type="button"
              onClick={() => {
                const next = fontSize === 'small' ? 'medium' : fontSize === 'medium' ? 'large' : 'small';
                setFontSize(next);
              }}
              className="flex items-center gap-0.5 px-2 py-0.5 rounded-md hover:bg-white/15 text-slate-200 hover:text-white transition cursor-pointer text-[11px] font-medium"
              title="Adjust subtitle size"
            >
              <Type className="w-3 h-3 text-sky-400" />
              <span>{fontSize === 'small' ? 'Small' : fontSize === 'medium' ? 'Medium' : 'Large'}</span>
            </button>

            <div className="w-[1px] h-3 bg-white/20" />

            {/* Close / Turn Off Subtitles */}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md hover:bg-rose-500/20 hover:text-rose-300 text-slate-400 transition cursor-pointer"
              title="Turn off live subtitles"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Subtitle Text Pill (Hugs text cleanly without a giant boxed panel) */}
          <div
            className="bg-black/75 sm:bg-black/80 backdrop-blur-sm px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl border border-white/10 shadow-2xl text-center inline-block max-w-full"
            style={{
              boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.7), inset 0 1px 0 0 rgba(255, 255, 255, 0.1)',
            }}
          >
            {/* Optional Previous Sentence (Dimmer line above for natural 2-line movie dialog flow) */}
            {previousSubtitle && previousSubtitle.text && (
              <p
                className="text-xs sm:text-sm text-slate-300/80 font-normal tracking-wide leading-snug mb-1 line-clamp-1"
                style={{
                  textShadow: '0 1px 2px rgba(0, 0, 0, 0.95), 0 0 2px #000',
                }}
              >
                {previousSubtitle.speakerName && (
                  <span className="font-semibold text-amber-400/80 mr-1.5 select-none">
                    [{previousSubtitle.speakerName}]
                  </span>
                )}
                <span>{previousSubtitle.text}</span>
              </p>
            )}

            {/* Active Subtitle Sentence (Cinema-style high contrast outline and readable typography) */}
            <p
              className={`${fontSizes[fontSize]} font-medium text-white tracking-wide leading-relaxed text-center break-words`}
              style={{
                textShadow:
                  '0 1px 2px rgba(0, 0, 0, 1), 0 2px 4px rgba(0, 0, 0, 0.95), 0 0 6px rgba(0, 0, 0, 0.8), 0 0 1px #000',
              }}
            >
              {activeSubtitle.speakerName && (
                <span className="font-semibold text-amber-300 mr-2 drop-shadow-md select-none inline-block">
                  [{activeSubtitle.speakerName}]
                </span>
              )}
              <span
                className={`${
                  activeSubtitle.isInterim
                    ? 'text-slate-100 opacity-95 italic'
                    : 'text-white opacity-100'
                }`}
              >
                {activeSubtitle.text}
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default LiveCaptionsOverlay;
