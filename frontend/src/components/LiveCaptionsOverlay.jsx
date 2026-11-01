import React, { useState, useEffect, useRef } from 'react';
import { Globe, X, Type, Check, ChevronDown, Sparkles, Languages } from 'lucide-react';
import { transliterateHindiToHinglish, containsDevanagari } from '../utils/hinglishTransliteration.js';

const SUPPORTED_RECOGNITION_LANGUAGES = [
  { code: 'en-IN', label: 'English (India)', short: 'IN', title: 'English (India)' },
  { code: 'hi-IN', label: 'Hinglish (Hindi in Roman text)', short: 'HI', title: 'Hinglish' },
  { code: 'mr-IN', label: 'Marathi (मराठी)', short: 'MR', title: 'Marathi' },
  { code: 'en-US', label: 'English (US)', short: 'US', title: 'EN-US' },
];

export const LiveCaptionsOverlay = ({
  isEnabled = false,
  onClose,
  captions = [], // [{ id, speakerName, text, language, isFinal, timestamp }]
  interimText = '',
  latestLocalTranscript = null, // { text, speaker, timestamp }
  currentSpeaker = '',
  selectedLanguage = 'en-IN',
  onLanguageChange,
  // Live Translation Props
  liveTranslationEnabled = false,
  translationTargetLang = 'hi',
  translations = [],
  translationInterim = null,
  onToggleLiveTranslation = null,
  onTranslationTargetChange = null,
  supportedTranslationLanguages = [],
}) => {
  const [fontSize, setFontSize] = useState('medium'); // 'small' | 'medium' | 'large'
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showTranslateMenu, setShowTranslateMenu] = useState(false);
  const [activeSubtitle, setActiveSubtitle] = useState(null);
  const [previousSubtitle, setPreviousSubtitle] = useState(null);
  const [isFadedOut, setIsFadedOut] = useState(false);
  const [showActivatedToast, setShowActivatedToast] = useState(false);

  const silenceTimeoutRef = useRef(null);
  const menuRef = useRef(null);
  const translateMenuRef = useRef(null);
  const lastProcessedIdRef = useRef('');
  const lastProcessedFinalTextRef = useRef('');

  // 1. Brief confirmation pill when captions are first enabled
  useEffect(() => {
    if (isEnabled) {
      setShowActivatedToast(true);
      const toastTimer = setTimeout(() => {
        setShowActivatedToast(false);
      }, 2000);
      return () => clearTimeout(toastTimer);
    } else {
      setShowActivatedToast(false);
      setActiveSubtitle(null);
      setPreviousSubtitle(null);
      setIsFadedOut(false);
    }
  }, [isEnabled]);

  // Reset silence timer helper
  const scheduleSilenceFade = (ms = 5000) => {
    if (silenceTimeoutRef.current) {
      clearTimeout(silenceTimeoutRef.current);
    }
    silenceTimeoutRef.current = setTimeout(() => {
      setIsFadedOut(true);
      setPreviousSubtitle(null);
    }, ms);
  };

  // 2. Local Interim Speech (0ms real-time display while user is speaking)
  useEffect(() => {
    if (!isEnabled || liveTranslationEnabled) return;

    if (interimText && interimText.trim()) {
      const cleanInterim = transliterateHindiToHinglish(interimText.trim());
      setIsFadedOut(false);

      setActiveSubtitle({
        id: 'local_interim',
        speakerName: currentSpeaker || 'You',
        text: cleanInterim,
        isInterim: true,
        timestamp: Date.now(),
      });

      scheduleSilenceFade(6000);
    }
  }, [isEnabled, liveTranslationEnabled, interimText, currentSpeaker]);

  // 3. Local Finalized Sentence (No waiting for network roundtrip)
  useEffect(() => {
    if (!isEnabled || liveTranslationEnabled || !latestLocalTranscript?.text) return;

    const cleanText = transliterateHindiToHinglish(latestLocalTranscript.text.trim());
    if (!cleanText) return;

    setIsFadedOut(false);
    setActiveSubtitle((current) => {
      if (current && !current.isInterim && current.text !== cleanText) {
        setPreviousSubtitle(current);
      }
      return {
        id: 'local_final_' + Date.now(),
        speakerName: latestLocalTranscript.speaker || currentSpeaker || 'You',
        text: cleanText,
        isInterim: false,
        timestamp: Date.now(),
      };
    });

    scheduleSilenceFade(5000);
  }, [isEnabled, liveTranslationEnabled, latestLocalTranscript, currentSpeaker]);

  // 4. Remote participant broadcast captions (from Socket.IO stream)
  useEffect(() => {
    if (!isEnabled || liveTranslationEnabled || !captions || captions.length === 0) return;

    const latest = captions[captions.length - 1];
    if (!latest || !latest.text || !latest.text.trim()) return;

    const cleanText = transliterateHindiToHinglish(latest.text.trim());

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
      if (current && !current.isInterim && current.text !== cleanText) {
        setPreviousSubtitle(current);
      }
      return {
        id: latest.id || String(Date.now()),
        speakerName: latest.speakerName || 'Speaker',
        text: cleanText,
        isInterim: latest.isFinal === false,
        timestamp: latest.timestamp || Date.now(),
      };
    });

    scheduleSilenceFade(5000);
  }, [isEnabled, liveTranslationEnabled, captions]);

  // 5. Live Speech Translation: Active Interim Update
  useEffect(() => {
    if (!isEnabled || !liveTranslationEnabled || !translationInterim) return;

    let displayText = translationInterim.translatedText || translationInterim.originalText;
    if (!displayText || !displayText.trim()) return;

    if (
      (translationTargetLang === 'hi' || translationTargetLang.startsWith('hi')) &&
      containsDevanagari(displayText)
    ) {
      displayText = transliterateHindiToHinglish(displayText);
    }

    setIsFadedOut(false);
    setActiveSubtitle({
      id: 'trans_interim_' + (translationInterim.id || 'interim'),
      speakerName: translationInterim.speakerName || currentSpeaker || 'Speaker',
      text: displayText.trim(),
      isInterim: true,
      isTranslated: Boolean(translationInterim.translatedText),
      targetLang: translationTargetLang,
      timestamp: Date.now(),
    });

    scheduleSilenceFade(6000);
  }, [isEnabled, liveTranslationEnabled, translationInterim, currentSpeaker, translationTargetLang]);

  // 6. Live Speech Translation: Finalized Sentence Update
  useEffect(() => {
    if (!isEnabled || !liveTranslationEnabled || !translations || translations.length === 0) return;

    const latest = translations[translations.length - 1];
    if (!latest) return;

    let displayText = latest.translatedText || latest.originalText;
    if (!displayText || !displayText.trim()) return;

    const tgt = latest.targetLang || translationTargetLang;
    if ((tgt === 'hi' || tgt.startsWith('hi')) && containsDevanagari(displayText)) {
      displayText = transliterateHindiToHinglish(displayText);
    }

    setIsFadedOut(false);
    setActiveSubtitle((current) => {
      if (current && !current.isInterim && current.text !== displayText) {
        setPreviousSubtitle(current);
      }
      return {
        id: latest.id || 'trans_' + Date.now(),
        speakerName: latest.speakerName || currentSpeaker || 'Speaker',
        text: displayText.trim(),
        isInterim: Boolean(latest.isPending),
        isTranslated: Boolean(latest.translatedText),
        targetLang: tgt,
        timestamp: latest.timestamp || Date.now(),
      };
    });

    scheduleSilenceFade(5000);
  }, [isEnabled, liveTranslationEnabled, translations, currentSpeaker, translationTargetLang]);

  // Clean up silence timer on unmount
  useEffect(() => {
    return () => {
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
      }
    };
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowLangMenu(false);
      }
      if (translateMenuRef.current && !translateMenuRef.current.contains(e.target)) {
        setShowTranslateMenu(false);
      }
    };
    if (showLangMenu || showTranslateMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showLangMenu, showTranslateMenu]);

  if (!isEnabled) return null;

  const fontSizes = {
    small: 'text-xs sm:text-sm',
    medium: 'text-sm sm:text-base md:text-[17px]',
    large: 'text-base sm:text-lg md:text-xl',
  };

  const currentLangObj =
    SUPPORTED_RECOGNITION_LANGUAGES.find((l) => l.code === selectedLanguage) || SUPPORTED_RECOGNITION_LANGUAGES[0];

  const currentTargetLangObj =
    supportedTranslationLanguages.find((l) => l.code === translationTargetLang) || {
      name: translationTargetLang?.toUpperCase() || 'EN',
      flag: '🌐',
    };

  const hasVisibleSubtitle = !isFadedOut && activeSubtitle && activeSubtitle.text;

  return (
    <div
      className="absolute bottom-4 sm:bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 z-30 w-full max-w-4xl px-4 pointer-events-none select-none flex flex-col items-center justify-end"
      aria-live="polite"
    >
      {/* 1. Brief Activation Toast */}
      {showActivatedToast && !hasVisibleSubtitle && (
        <div className="pointer-events-auto mb-2 animate-fadeIn bg-black/85 backdrop-blur-md border border-white/15 px-4 py-1.5 rounded-full shadow-2xl flex items-center gap-2.5 text-xs text-slate-200">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold text-white">Live Subtitles Active</span>
          <span className="text-white/30">•</span>
          <span className="text-amber-300 font-semibold">
            {liveTranslationEnabled
              ? `Translating to ${currentTargetLangObj.name} (${currentTargetLangObj.flag})`
              : currentLangObj.label}
          </span>
        </div>
      )}

      {/* 2. Professional Cinema-Grade Movie Subtitle Area */}
      {hasVisibleSubtitle && (
        <div
          className={`pointer-events-auto relative group max-w-[94vw] sm:max-w-2xl md:max-w-3xl transition-all duration-300 ease-out flex flex-col items-center ${
            isFadedOut ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Subtitle Control Bar: Quick Language Switch, Translation Toggle, Font Size & Close */}
          <div className="mb-2 flex items-center gap-1.5 bg-black/85 backdrop-blur-md border border-white/20 px-3 py-1 rounded-full shadow-2xl text-xs text-slate-300 transition-opacity">
            {/* Quick 1-Tap Language Toggle: हिन्दी vs English */}
            <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-full">
              <button
                type="button"
                onClick={() => onLanguageChange?.('hi-IN')}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                  selectedLanguage === 'hi-IN'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
                title="Switch subtitle speech recognition to Hinglish (Hindi in Roman letters)"
              >
                <span>🇮🇳 Hinglish</span>
              </button>

              <button
                type="button"
                onClick={() => onLanguageChange?.('en-IN')}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                  selectedLanguage === 'en-IN' || selectedLanguage === 'en-US'
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
                title="Switch subtitle speech recognition to English"
              >
                <span>🌐 English</span>
              </button>
            </div>

            {/* Recognition Language Selector Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setShowLangMenu(!showLangMenu)}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-white/15 text-slate-200 hover:text-white transition cursor-pointer text-[11px]"
                title="More recognition languages"
              >
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {showLangMenu && (
                <div className="absolute bottom-full mb-2 left-0 w-44 bg-[#1e1f20] border border-white/15 rounded-xl p-1 shadow-2xl z-50 text-xs animate-fadeIn">
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/10 mb-1">
                    Recognition Language
                  </div>
                  {SUPPORTED_RECOGNITION_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        onLanguageChange?.(lang.code);
                        setShowLangMenu(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer text-xs ${
                        selectedLanguage === lang.code
                          ? 'bg-amber-500/20 text-amber-300 font-semibold'
                          : 'hover:bg-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <span>{lang.label}</span>
                      {selectedLanguage === lang.code && <Check className="w-3.5 h-3.5 text-amber-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />

            {/* Live Translation Direct Toggle & Target Selector */}
            {onToggleLiveTranslation && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleLiveTranslation}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                    liveTranslationEnabled
                      ? 'bg-emerald-500 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                  title={liveTranslationEnabled ? 'Turn off live translation' : 'Translate speech in real time'}
                >
                  <Languages className="w-3 h-3" />
                  <span>{liveTranslationEnabled ? `Translate: ${currentTargetLangObj.name}` : 'Translate'}</span>
                </button>

                {liveTranslationEnabled && supportedTranslationLanguages.length > 0 && (
                  <div className="relative" ref={translateMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowTranslateMenu(!showTranslateMenu)}
                      className="p-1 rounded-md hover:bg-white/15 text-slate-200 transition cursor-pointer"
                      title="Select translation target language"
                    >
                      <ChevronDown className="w-3 h-3 opacity-70" />
                    </button>

                    {showTranslateMenu && (
                      <div className="absolute bottom-full mb-2 right-0 w-48 max-h-56 overflow-y-auto bg-[#1e1f20] border border-white/15 rounded-xl p-1 shadow-2xl z-50 text-xs animate-fadeIn custom-scrollbar">
                        <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/10 mb-1">
                          Translate Into
                        </div>
                        {supportedTranslationLanguages.map((tl) => (
                          <button
                            key={tl.code}
                            type="button"
                            onClick={() => {
                              onTranslationTargetChange?.(tl.code);
                              setShowTranslateMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer text-xs ${
                              translationTargetLang === tl.code
                                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                                : 'hover:bg-white/10 text-slate-300 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <span>{tl.flag}</span>
                              <span>{tl.name}</span>
                            </span>
                            {translationTargetLang === tl.code && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />

            {/* Font Size Selector (S / M / L) */}
            <button
              type="button"
              onClick={() => {
                const next = fontSize === 'small' ? 'medium' : fontSize === 'medium' ? 'large' : 'small';
                setFontSize(next);
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-white/15 text-slate-200 hover:text-white transition cursor-pointer text-[11px] font-medium"
              title="Adjust subtitle size"
            >
              <Type className="w-3 h-3 text-sky-400" />
              <span>{fontSize === 'small' ? 'S' : fontSize === 'medium' ? 'M' : 'L'}</span>
            </button>

            <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />

            {/* Close Subtitles */}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md hover:bg-rose-500/20 hover:text-rose-300 text-slate-400 transition cursor-pointer"
              title="Turn off live subtitles"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Subtitle Text Pill (Cinema-style high contrast outline and readable typography) */}
          <div
            className="bg-black/80 sm:bg-black/85 backdrop-blur-md px-5 sm:px-7 py-2.5 sm:py-3 rounded-2xl border border-white/15 shadow-2xl text-center inline-block max-w-full"
            style={{
              boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.75), inset 0 1px 0 0 rgba(255, 255, 255, 0.15)',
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

            {/* Active Subtitle Sentence */}
            <p
              className={`${fontSizes[fontSize]} font-medium text-white tracking-wide leading-relaxed text-center break-words`}
              style={{
                textShadow:
                  '0 1px 2px rgba(0, 0, 0, 1), 0 2px 4px rgba(0, 0, 0, 0.95), 0 0 6px rgba(0, 0, 0, 0.8), 0 0 1px #000',
              }}
            >
              {activeSubtitle.speakerName && (
                <span className="font-bold text-amber-300 mr-2 drop-shadow-md select-none inline-block">
                  [{activeSubtitle.speakerName}]
                </span>
              )}
              {activeSubtitle.isTranslated && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-950/70 border border-emerald-500/30 px-1.5 py-0.5 rounded mr-2 select-none align-middle">
                  <Languages className="w-2.5 h-2.5" />
                  <span>{activeSubtitle.targetLang?.toUpperCase() || 'TR'}</span>
                </span>
              )}
              <span
                className={`${
                  activeSubtitle.isInterim
                    ? 'text-slate-100 opacity-95 italic'
                    : 'text-white opacity-100 font-medium'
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
