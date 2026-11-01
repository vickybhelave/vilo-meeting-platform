import { useState, useRef, useEffect, useCallback } from 'react';
import {
  translateSpeechApi,
  checkTranslationStatusApi,
  TRANSLATION_LANGUAGES,
  SOURCE_LANGUAGES,
} from '../services/translationService.js';
import {
  transliterateHindiToHinglish,
  containsDevanagari,
  normalizeHinglishSpelling,
} from '../utils/hinglishTransliteration.js';

function formatTranslationOutput(text, targetLang) {
  if (!text) return '';
  const tgt = (targetLang || 'hi').toLowerCase();
  if (tgt === 'hi' || tgt.startsWith('hi')) {
    let result = text;
    if (containsDevanagari(result)) {
      result = transliterateHindiToHinglish(result);
    }
    return normalizeHinglishSpelling(result);
  }
  return text.trim();
}

export const useLiveTranslation = ({
  isEnabled = false,
  localInterimText = '',
  latestLocalTranscript = null,
  remoteCaptions = [],
  currentUserName = 'You',
}) => {
  // Saved language preferences (Hindi by default, Auto-detect source by default)
  const [targetLang, setTargetLangState] = useState(() => {
    try {
      return localStorage.getItem('meetflow_translation_target_lang') || 'hi';
    } catch (e) {
      return 'hi';
    }
  });

  const [sourceLang, setSourceLangState] = useState(() => {
    try {
      return localStorage.getItem('meetflow_translation_source_lang') || 'auto';
    } catch (e) {
      return 'auto';
    }
  });

  const [translations, setTranslations] = useState([]);
  const [activeInterim, setActiveInterim] = useState(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isServiceAvailable, setIsServiceAvailable] = useState(true);
  const [serviceError, setServiceError] = useState('');

  // Refs for tracking active operations and preventing duplicate processing
  const abortControllerRef = useRef(null);
  const interimDebounceTimerRef = useRef(null);
  const processedCaptionIdsRef = useRef(new Set());
  const lastProcessedLocalTranscriptRef = useRef(null);
  const isEnabledRef = useRef(isEnabled);
  const targetLangRef = useRef(targetLang);
  const sourceLangRef = useRef(sourceLang);

  useEffect(() => {
    isEnabledRef.current = isEnabled;
  }, [isEnabled]);

  useEffect(() => {
    targetLangRef.current = targetLang;
  }, [targetLang]);

  useEffect(() => {
    sourceLangRef.current = sourceLang;
  }, [sourceLang]);

  // Check service availability on mount
  useEffect(() => {
    let isMounted = true;
    checkTranslationStatusApi().then((status) => {
      if (!isMounted) return;
      if (status && status.isAvailable !== undefined) {
        setIsServiceAvailable(Boolean(status.isAvailable));
        if (!status.isAvailable) {
          setServiceError('AI translation key is not configured on the server.');
        }
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Update target language preference
  const setTargetLanguage = useCallback((langCode) => {
    const code = langCode || 'hi';
    setTargetLangState(code);
    try {
      localStorage.setItem('meetflow_translation_target_lang', code);
    } catch (e) {}
  }, []);

  // Update source language preference
  const setSourceLanguage = useCallback((langCode) => {
    const code = langCode || 'auto';
    setSourceLangState(code);
    try {
      localStorage.setItem('meetflow_translation_source_lang', code);
    } catch (e) {}
  }, []);

  // Clear translation history
  const clearTranslations = useCallback(() => {
    setTranslations([]);
    setActiveInterim(null);
    setServiceError('');
  }, []);

  // Abort any ongoing network translation
  const abortPendingTranslation = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (interimDebounceTimerRef.current) {
      clearTimeout(interimDebounceTimerRef.current);
      interimDebounceTimerRef.current = null;
    }
  };

  // When translation is disabled, halt processing immediately
  useEffect(() => {
    if (!isEnabled) {
      abortPendingTranslation();
      setActiveInterim(null);
      setIsTranslating(false);
    }
  }, [isEnabled]);

  // 1. Handle Local Interim Speech (Debounced 380ms to avoid word-by-word spam)
  useEffect(() => {
    if (!isEnabled || !localInterimText || !localInterimText.trim()) {
      if (!localInterimText) {
        setActiveInterim((curr) => (curr?.isLocal ? null : curr));
      }
      return;
    }

    const cleanText = localInterimText.trim();

    // Show interim text immediately in UI with pending translation state
    setActiveInterim({
      id: 'local_interim',
      speakerName: currentUserName || 'You',
      originalText: cleanText,
      translatedText: '',
      isPending: true,
      isLocal: true,
      timestamp: Date.now(),
    });

    // Clear previous pending interim debounce
    if (interimDebounceTimerRef.current) {
      clearTimeout(interimDebounceTimerRef.current);
    }

    // Ultra-Fast Debounce (160ms) - starts translation as soon as meaningful speech is available
    interimDebounceTimerRef.current = setTimeout(async () => {
      if (!isEnabledRef.current) return;

      abortPendingTranslation();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsTranslating(true);
      try {
        const result = await translateSpeechApi({
          text: cleanText,
          sourceLang: sourceLangRef.current,
          targetLang: targetLangRef.current,
          speakerName: currentUserName || 'You',
          signal: controller.signal,
        });

        if (isEnabledRef.current && result?.translatedText) {
          const formattedTranslation = formatTranslationOutput(result.translatedText, targetLangRef.current);
          setActiveInterim({
            id: 'local_interim',
            speakerName: currentUserName || 'You',
            originalText: cleanText,
            translatedText: formattedTranslation,
            isPending: false,
            isLocal: true,
            timestamp: Date.now(),
          });
        }
      } catch (err) {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.warn('[Translation] Interim translate notice:', err.message || err);
        }
      } finally {
        setIsTranslating(false);
      }
    }, 160);

    return () => {
      if (interimDebounceTimerRef.current) {
        clearTimeout(interimDebounceTimerRef.current);
      }
    };
  }, [isEnabled, localInterimText, currentUserName]);

  // 2. Handle Local Finalized Sentence (Translates immediately without debounce)
  useEffect(() => {
    if (!isEnabled || !latestLocalTranscript?.text) return;

    const cleanText = latestLocalTranscript.text.trim();
    if (!cleanText) return;

    // Avoid duplicate processing of identical final chunk
    const transcriptKey = `${latestLocalTranscript.timestamp}_${cleanText}`;
    if (lastProcessedLocalTranscriptRef.current === transcriptKey) return;
    lastProcessedLocalTranscriptRef.current = transcriptKey;

    abortPendingTranslation();
    setActiveInterim((curr) => (curr?.isLocal ? null : curr));

    const finalEntryId = 'trans_' + Date.now() + Math.random().toString(36).substring(2, 6);
    const speaker = latestLocalTranscript.speaker || currentUserName || 'You';

    // Optimistically add entry with pending translation state
    const pendingEntry = {
      id: finalEntryId,
      speakerName: speaker,
      originalText: cleanText,
      translatedText: '',
      sourceLang: sourceLangRef.current,
      targetLang: targetLangRef.current,
      timestamp: Date.now(),
      isFinal: true,
      isPending: true,
    };

    setTranslations((prev) => [...prev.slice(-49), pendingEntry]);
    setIsTranslating(true);

    translateSpeechApi({
      text: cleanText,
      sourceLang: sourceLangRef.current,
      targetLang: targetLangRef.current,
      speakerName: speaker,
    })
      .then((result) => {
        if (!isEnabledRef.current) return;
        const formatted = formatTranslationOutput(result?.translatedText, targetLangRef.current);
        setTranslations((prev) =>
          prev.map((item) =>
            item.id === finalEntryId
              ? {
                  ...item,
                  translatedText: formatted || (targetLangRef.current === 'hi' ? '' : cleanText),
                  sourceLang: result?.sourceLang || sourceLangRef.current,
                  targetLang: result?.targetLang || targetLangRef.current,
                  isPending: false,
                }
              : item
          )
        );
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        console.warn('[Translation] Finalized translate notice:', err.message || err);
        setTranslations((prev) =>
          prev.map((item) =>
            item.id === finalEntryId
              ? {
                  ...item,
                  translatedText: targetLangRef.current === 'hi' ? formatTranslationOutput(cleanText, 'hi') : cleanText,
                  isPending: false,
                  hasError: true,
                }
              : item
          )
        );
      })
      .finally(() => {
        setIsTranslating(false);
      });
  }, [isEnabled, latestLocalTranscript, currentUserName]);

  // 3. Handle Remote Participant Broadcast Captions (from Socket.IO stream)
  useEffect(() => {
    if (!isEnabled || !remoteCaptions || remoteCaptions.length === 0) return;

    const latest = remoteCaptions[remoteCaptions.length - 1];
    if (!latest || !latest.text || !latest.text.trim()) return;

    const captionId = latest.id || `${latest.timestamp}_${latest.speakerName}_${latest.text}`;
    if (processedCaptionIdsRef.current.has(captionId)) return;

    // If it's a final caption from another participant
    if (latest.isFinal) {
      processedCaptionIdsRef.current.add(captionId);

      // Clean up set size if too large
      if (processedCaptionIdsRef.current.size > 200) {
        processedCaptionIdsRef.current.clear();
      }

      const cleanText = latest.text.trim();
      const speaker = latest.speakerName || 'Speaker';
      const remoteEntryId = 'remote_' + Date.now() + Math.random().toString(36).substring(2, 6);

      const pendingEntry = {
        id: remoteEntryId,
        speakerName: speaker,
        originalText: cleanText,
        translatedText: '',
        sourceLang: latest.language || sourceLangRef.current,
        targetLang: targetLangRef.current,
        timestamp: latest.timestamp || Date.now(),
        isFinal: true,
        isPending: true,
      };

      setTranslations((prev) => [...prev.slice(-49), pendingEntry]);

      translateSpeechApi({
        text: cleanText,
        sourceLang: latest.language || sourceLangRef.current,
        targetLang: targetLangRef.current,
        speakerName: speaker,
      })
        .then((result) => {
          if (!isEnabledRef.current) return;
          const formatted = formatTranslationOutput(result?.translatedText, targetLangRef.current);
          setTranslations((prev) =>
            prev.map((item) =>
              item.id === remoteEntryId
                ? {
                    ...item,
                    translatedText: formatted || (targetLangRef.current === 'hi' ? '' : cleanText),
                    isPending: false,
                  }
                : item
            )
          );
        })
        .catch((err) => {
          if (err.name === 'CanceledError' || err.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
            return;
          }
          console.warn('[Translation] Remote translate notice:', err.message || err);
          setTranslations((prev) =>
            prev.map((item) =>
              item.id === remoteEntryId
                ? {
                    ...item,
                    translatedText: targetLangRef.current === 'hi' ? formatTranslationOutput(cleanText, 'hi') : cleanText,
                    isPending: false,
                    hasError: true,
                  }
                : item
            )
          );
        });
    } else {
      // Remote interim speech - immediate preview with fast interim translation
      const remoteClean = latest.text.trim();
      setActiveInterim({
        id: 'remote_interim',
        speakerName: latest.speakerName || 'Speaker',
        originalText: remoteClean,
        translatedText: '',
        isPending: true,
        isLocal: false,
        timestamp: Date.now(),
      });

      translateSpeechApi({
        text: remoteClean,
        sourceLang: latest.language || sourceLangRef.current,
        targetLang: targetLangRef.current,
        speakerName: latest.speakerName || 'Speaker',
      })
        .then((result) => {
          if (!isEnabledRef.current || !result?.translatedText) return;
          const formatted = formatTranslationOutput(result.translatedText, targetLangRef.current);
          setActiveInterim({
            id: 'remote_interim',
            speakerName: latest.speakerName || 'Speaker',
            originalText: remoteClean,
            translatedText: formatted,
            isPending: false,
            isLocal: false,
            timestamp: Date.now(),
          });
        })
        .catch(() => {});
    }
  }, [isEnabled, remoteCaptions]);

  return {
    targetLang,
    sourceLang,
    translations,
    activeInterim,
    isTranslating,
    isServiceAvailable,
    serviceError,
    setTargetLanguage,
    setSourceLanguage,
    clearTranslations,
    supportedLanguages: TRANSLATION_LANGUAGES,
    sourceLanguages: SOURCE_LANGUAGES,
  };
};

export default useLiveTranslation;
