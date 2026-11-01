import React, { useState, useEffect, useRef } from 'react';
import {
  Languages,
  X,
  Trash2,
  Minimize2,
  Maximize2,
  ChevronDown,
  Volume2,
  Sparkles,
  ArrowRight,
  AlertCircle,
  Check,
  Globe,
} from 'lucide-react';
import {
  transliterateHindiToHinglish,
  containsDevanagari,
  normalizeHinglishSpelling,
} from '../utils/hinglishTransliteration.js';

function cleanTranslationDisplay(text, lang) {
  if (!text) return '';
  const l = (lang || 'hi').toLowerCase();
  if (l === 'hi' || l.startsWith('hi')) {
    let res = text;
    if (containsDevanagari(res)) {
      res = transliterateHindiToHinglish(res);
    }
    return normalizeHinglishSpelling(res);
  }
  return text;
}

export const LiveTranslationPanel = ({
  isOpen = false,
  onClose,
  translations = [],
  activeInterim = null,
  isTranslating = false,
  sourceLang = 'auto',
  targetLang = 'hi',
  onSourceLangChange,
  onTargetLangChange,
  supportedLanguages = [],
  sourceLanguages = [],
  onClear,
  isServiceAvailable = true,
  serviceError = '',
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [showSourceMenu, setShowSourceMenu] = useState(false);
  const [showTargetMenu, setShowTargetMenu] = useState(false);
  const scrollContainerRef = useRef(null);
  const sourceMenuRef = useRef(null);
  const targetMenuRef = useRef(null);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (sourceMenuRef.current && !sourceMenuRef.current.contains(e.target)) {
        setShowSourceMenu(false);
      }
      if (targetMenuRef.current && !targetMenuRef.current.contains(e.target)) {
        setShowTargetMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-scroll to bottom as new speech arrives
  useEffect(() => {
    if (!isMinimized && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [translations, activeInterim, isMinimized]);

  if (!isOpen) return null;

  const currentTargetMeta =
    supportedLanguages.find((l) => l.code === targetLang) || {
      code: 'hi',
      name: 'Hindi',
      nativeName: 'हिन्दी',
      flag: '🇮🇳',
    };

  const currentSourceMeta =
    sourceLanguages.find((l) => l.code === sourceLang) || {
      code: 'auto',
      name: 'Auto-detect',
      nativeName: 'Auto',
      flag: '🌐',
    };

  // Minimized Floating Pill Mode
  if (isMinimized) {
    const latestItem =
      activeInterim || (translations.length > 0 ? translations[translations.length - 1] : null);

    return (
      <div className="absolute left-3 sm:left-6 top-16 sm:top-20 z-40 bg-[#1e1f20]/95 backdrop-blur-xl border border-indigo-500/40 rounded-2xl p-2.5 shadow-2xl flex items-center gap-3 w-80 text-xs animate-fadeIn pointer-events-auto">
        <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
          <Languages className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 font-semibold text-slate-200">
            <span>Translation</span>
            <span className="text-[10px] bg-indigo-500/30 text-indigo-300 px-1.5 py-0.5 rounded font-mono">
              {currentTargetMeta.nativeName || currentTargetMeta.name}
            </span>
            {isTranslating && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping ml-auto" />
            )}
          </div>
          <p className="truncate text-slate-400 mt-0.5">
            {latestItem
              ? cleanTranslationDisplay(latestItem.translatedText || latestItem.originalText, targetLang)
              : 'Listening for speech...'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          title="Expand translation panel"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          title="Turn off live translation"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="absolute left-3 sm:left-6 top-16 sm:top-20 bottom-24 sm:bottom-28 z-40 w-[calc(100vw-24px)] sm:w-96 max-w-sm flex flex-col pointer-events-auto transition-all duration-200">
      <div className="bg-[#1e1f20]/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl flex flex-col flex-1 overflow-hidden">
        {/* Panel Header */}
        <div className="p-3.5 border-b border-white/10 flex items-center justify-between bg-black/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shadow-inner">
              <Languages className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white tracking-wide">Live Translation</h3>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Live translation active" />
              </div>
              <p className="text-[10px] text-slate-400">Continuous speech-to-text translation</p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onClear && translations.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                title="Clear translation history"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              title="Minimize panel"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              title="Turn off live translation"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Language Selection Row */}
        <div className="p-2.5 px-3 bg-[#18191a]/80 border-b border-white/5 flex items-center gap-2 text-xs">
          {/* Source Language Picker */}
          <div className="relative flex-1" ref={sourceMenuRef}>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
              From
            </label>
            <button
              type="button"
              onClick={() => {
                setShowSourceMenu(!showSourceMenu);
                setShowTargetMenu(false);
              }}
              className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition cursor-pointer text-left"
            >
              <span className="truncate flex items-center gap-1.5">
                <span>{currentSourceMeta.flag}</span>
                <span className="font-medium">{currentSourceMeta.name}</span>
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
            </button>

            {showSourceMenu && (
              <div className="absolute top-full left-0 mt-1 w-48 max-h-56 overflow-y-auto bg-[#242526] border border-white/10 rounded-xl shadow-2xl p-1 z-50 text-xs custom-scrollbar">
                {sourceLanguages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      onSourceLangChange?.(lang.code);
                      setShowSourceMenu(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer ${
                      sourceLang === lang.code
                        ? 'bg-indigo-600/30 text-indigo-300 font-semibold'
                        : 'hover:bg-white/5 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span>{lang.flag}</span>
                      <span>{lang.name}</span>
                    </span>
                    {sourceLang === lang.code && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 text-slate-400 shrink-0">
            <ArrowRight className="w-3.5 h-3.5" />
          </div>

          {/* Target Language Picker (Default Hindi) */}
          <div className="relative flex-1" ref={targetMenuRef}>
            <label className="text-[10px] uppercase font-bold text-indigo-400 block mb-0.5 tracking-wider">
              Translate To
            </label>
            <button
              type="button"
              onClick={() => {
                setShowTargetMenu(!showTargetMenu);
                setShowSourceMenu(false);
              }}
              className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-200 transition cursor-pointer text-left"
            >
              <span className="truncate flex items-center gap-1.5">
                <span>{currentTargetMeta.flag}</span>
                <span className="font-semibold">{currentTargetMeta.nativeName}</span>
              </span>
              <ChevronDown className="w-3 h-3 text-indigo-400 shrink-0" />
            </button>

            {showTargetMenu && (
              <div className="absolute top-full right-0 mt-1 w-52 max-h-56 overflow-y-auto bg-[#242526] border border-white/10 rounded-xl shadow-2xl p-1 z-50 text-xs custom-scrollbar">
                {supportedLanguages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      onTargetLangChange?.(lang.code);
                      setShowTargetMenu(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer ${
                      targetLang === lang.code
                        ? 'bg-indigo-600/30 text-indigo-300 font-semibold'
                        : 'hover:bg-white/5 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span>{lang.flag}</span>
                      <span>{lang.nativeName}</span>
                      <span className="text-[10px] text-slate-400 font-normal">({lang.name})</span>
                    </span>
                    {targetLang === lang.code && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Configuration or Error Banner */}
        {(!isServiceAvailable || serviceError) && (
          <div className="p-2.5 m-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-2 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold">Notice: </span>
              <span>{serviceError || 'Live translation service is currently initializing or unavailable.'}</span>
            </div>
          </div>
        )}

        {/* Conversation / Translation Speech Stream */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar text-xs"
        >
          {translations.length === 0 && !activeInterim && (
            <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-400">
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 mb-3">
                <Globe className="w-6 h-6 text-indigo-400/80" />
              </div>
              <p className="font-medium text-slate-300 text-sm">Waiting for speech...</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-[220px]">
                Speak English (or any selected language). Recognized speech and its live Hindi translation will appear here.
              </p>
            </div>
          )}

          {/* Finalized Translated Sentences */}
          {translations.map((item) => (
            <div
              key={item.id}
              className="bg-[#242628]/90 border border-white/5 hover:border-white/10 rounded-2xl p-3 shadow-md transition"
            >
              {/* Speaker & Timestamp Header */}
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  {item.speakerName}
                </span>
                <span className="text-[10px] text-slate-400">
                  {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              {/* Original Recognized Speech */}
              <div className="text-slate-300 text-xs mb-2 leading-relaxed pl-2 border-l-2 border-slate-600/40">
                <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider mb-0.5">
                  Original
                </span>
                {item.originalText}
              </div>

              {/* Translated Speech (Prominent & Styled) */}
              <div className="bg-indigo-950/40 border border-indigo-500/20 rounded-xl p-2.5 shadow-inner">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-[9px] uppercase font-bold text-indigo-300 tracking-wider flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                    {currentTargetMeta.nativeName} ({currentTargetMeta.name})
                  </span>
                  {item.isPending && (
                    <span className="text-[9px] text-indigo-300 animate-pulse">Translating...</span>
                  )}
                </div>
                <p className="text-sm font-medium text-white leading-relaxed">
                  {cleanTranslationDisplay(item.translatedText, item.targetLang || targetLang) || (
                    <span className="text-slate-400 italic flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                      Translating sentence...
                    </span>
                  )}
                </p>
              </div>
            </div>
          ))}

          {/* Active Live Interim Speech (Streaming while user speaks) */}
          {activeInterim && (
            <div className="bg-indigo-950/20 border border-indigo-500/40 rounded-2xl p-3 shadow-lg animate-pulse">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-indigo-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
                  {activeInterim.speakerName} (Speaking)
                </span>
                <span className="text-[9px] text-indigo-300 font-mono">Live</span>
              </div>

              {/* Live Recognized Speech */}
              <div className="text-slate-200 text-xs mb-2 leading-relaxed pl-2 border-l-2 border-indigo-400/50">
                <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider mb-0.5">
                  Original Speech
                </span>
                {activeInterim.originalText}
              </div>

              {/* Live Interim Translation */}
              <div className="bg-indigo-900/30 border border-indigo-500/30 rounded-xl p-2.5">
                <span className="text-[9px] uppercase font-bold text-indigo-300 tracking-wider block mb-0.5 flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                  {currentTargetMeta.nativeName} Translation
                </span>
                <p className="text-sm font-medium text-white leading-relaxed">
                  {activeInterim.translatedText ? (
                    cleanTranslationDisplay(activeInterim.translatedText, targetLang)
                  ) : (
                    <span className="text-indigo-300/80 italic flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                      Translating in real-time...
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Panel Footer */}
        <div className="p-2 px-3 border-t border-white/5 bg-black/30 flex items-center justify-between text-[10px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-indigo-400" />
            <span>AI Multilingual Live Engine</span>
          </div>
          <span>
            {translations.length} {translations.length === 1 ? 'sentence' : 'sentences'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default LiveTranslationPanel;
