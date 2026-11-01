import { useState, useRef, useEffect, useCallback } from 'react';
import { meetingService } from '../services/meetingService.js';
import { transliterateHindiToHinglish } from '../utils/hinglishTransliteration.js';

export const useMeetingTranscription = (
  meetingId,
  userName = 'Participant',
  isAudioMuted = false,
  participantNames = [],
  onTranscriptProduced = null,
  externalTranscripts = []
) => {
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcripts, setTranscripts] = useState([]);
  const [interimText, setInterimText] = useState('');
  const [transcriptionError, setTranscriptionError] = useState('');

  const recognitionRef = useRef(null);
  const isTranscribingRef = useRef(false);
  const currentLangRef = useRef('en-IN');
  const participantNamesRef = useRef(participantNames);
  const broadcastCallbackRef = useRef(null);
  const onTranscriptProducedRef = useRef(onTranscriptProduced);
  const lastBroadcastTimeRef = useRef(0);
  const broadcastTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const isAudioMutedRef = useRef(isAudioMuted);

  useEffect(() => {
    participantNamesRef.current = participantNames;
  }, [participantNames]);

  useEffect(() => {
    onTranscriptProducedRef.current = onTranscriptProduced;
  }, [onTranscriptProduced]);

  // Load existing meeting conversation transcripts on mount or meetingId change
  useEffect(() => {
    if (!meetingId) return;
    let isMounted = true;
    meetingService.getTranscripts(meetingId).then((history) => {
      if (isMounted && Array.isArray(history) && history.length > 0) {
        setTranscripts((prev) => {
          const idSet = new Set(prev.map((t) => t.id));
          const toAdd = history.filter((h) => h && h.id && !idSet.has(h.id));
          if (toAdd.length === 0) return prev;
          const merged = [...prev, ...toAdd];
          merged.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
          return merged;
        });
      }
    }).catch((e) => {
      console.warn('[Transcription] Initial transcript load notice:', e.message);
    });
    return () => {
      isMounted = false;
    };
  }, [meetingId]);

  // Sync external multi-participant transcripts from Socket.IO room broadcast
  useEffect(() => {
    if (Array.isArray(externalTranscripts) && externalTranscripts.length > 0) {
      setTranscripts((prev) => {
        const idSet = new Set(prev.map((t) => t.id));
        const toAdd = externalTranscripts.filter((et) => et && et.id && !idSet.has(et.id));
        if (toAdd.length === 0) return prev;
        const merged = [...prev, ...toAdd];
        merged.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
        return merged;
      });
    }
  }, [externalTranscripts]);

  useEffect(() => {
    isAudioMutedRef.current = isAudioMuted;
    if (isAudioMuted && isTranscribingRef.current) {
      // User is muted: abort active recognition session to avoid capturing system noises
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.abort();
        } catch (e) {}
        recognitionRef.current = null;
      }
      setInterimText('');
    } else if (!isAudioMuted && isTranscribingRef.current && !recognitionRef.current) {
      // User unmuted: auto-resume transcription immediately
      restartRecognitionSession();
    }
  }, [isAudioMuted]);

  // Check Web Speech API support across Chrome, Chromium, Edge, and Safari
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSupported = Boolean(SpeechRecognition);

  // Helper to safely tear down an existing recognition instance without triggering onend loop
  const teardownActiveRecognition = () => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch (e) {}
      recognitionRef.current = null;
    }
  };

  // Helper to instantiate a brand NEW SpeechRecognition object (Chrome requires a fresh instance)
  const restartRecognitionSession = useCallback(() => {
    if (!isSupported || !isTranscribingRef.current || isAudioMutedRef.current) {
      return;
    }

    teardownActiveRecognition();

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      // Real-time Low-Latency Configuration (interim results stream immediately as speech happens)
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = currentLangRef.current || 'en-IN';

      // Enhance recognition accuracy with meeting participant names & contextual vocabulary
      const SpeechGrammarList = window.SpeechGrammarList || window.webkitSpeechGrammarList;
      if (SpeechGrammarList) {
        try {
          const names = [userName, ...(participantNamesRef.current || [])]
            .filter(Boolean)
            .flatMap((n) => n.split(/\s+/))
            .filter((n) => n.length > 2);
          const uniqueVocab = [...new Set(['Keshav', 'Bhilaee', 'Vicky', 'Bhelave', 'Gondia', 'Maharashtra', ...names])];
          if (uniqueVocab.length > 0) {
            const grammar = `#JSGF V1.0; grammar names; public <name> = ${uniqueVocab.join(' | ')} ;`;
            const speechRecognitionList = new SpeechGrammarList();
            speechRecognitionList.addFromString(grammar, 1);
            recognition.grammars = speechRecognitionList;
          }
        } catch (gErr) {
          // Grammar is optional, proceed if unsupported in current browser
        }
      }

      recognition.onstart = () => {
        setIsTranscribing(true);
      };

      recognition.onresult = (event) => {
        if (isAudioMutedRef.current) return;

        let currentInterim = '';
        let finalChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript?.trim();
          if (!text) continue;

          if (res.isFinal) {
            finalChunk += (finalChunk ? ' ' : '') + text;
          } else {
            currentInterim += (currentInterim ? ' ' : '') + text;
          }
        }

        // Verbatim word-to-word speech (preserve original spoken words without rewriting or forced transliteration)
        const processedFinal = finalChunk.trim();
        const processedInterim = currentInterim.trim();

        // 1. Process Finalized Sentence Chunk Immediately
        if (processedFinal) {
          const newEntry = {
            id: 'ts_' + Date.now() + Math.random().toString(36).substring(2, 6),
            speaker: userName || 'Participant',
            text: processedFinal,
            timestamp: new Date().toISOString(),
            language: currentLangRef.current || 'en-IN',
          };

          // Cancel any pending throttled interim broadcast and send final immediately
          if (broadcastTimerRef.current) {
            clearTimeout(broadcastTimerRef.current);
            broadcastTimerRef.current = null;
          }
          if (typeof broadcastCallbackRef.current === 'function') {
            broadcastCallbackRef.current(processedFinal, true, currentLangRef.current || 'en-IN');
          }

          // Broadcast to multi-participant meeting room via Socket.IO
          if (typeof onTranscriptProducedRef.current === 'function') {
            onTranscriptProducedRef.current(newEntry);
          }

          setTranscripts((prev) => {
            if (prev.some((t) => t.id === newEntry.id)) return prev;
            const updated = [...prev, newEntry];
            if (meetingId) {
              meetingService.saveTranscripts(meetingId, [newEntry]).catch((err) => {
                console.warn('[Transcription] Auto-save notice:', err.message);
              });
            }
            return updated;
          });
        }

        // 2. Process Interim (Live While Speaking) with 0ms UI update & throttled broadcast
        setInterimText(processedInterim);

        if (processedInterim && typeof broadcastCallbackRef.current === 'function') {
          const now = Date.now();
          const timeSinceLast = now - lastBroadcastTimeRef.current;
          if (timeSinceLast > 90) {
            lastBroadcastTimeRef.current = now;
            broadcastCallbackRef.current(processedInterim, false, currentLangRef.current || 'en-IN');
          } else if (!broadcastTimerRef.current) {
            broadcastTimerRef.current = setTimeout(() => {
              broadcastTimerRef.current = null;
              lastBroadcastTimeRef.current = Date.now();
              if (broadcastCallbackRef.current && processedInterim) {
                broadcastCallbackRef.current(processedInterim, false, currentLangRef.current || 'en-IN');
              }
            }, 90 - timeSinceLast);
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'network') {
          console.warn('[Transcription] Web Speech network notice, auto-restarting...');
          return;
        }
        if (event.error === 'not-allowed') {
          setTranscriptionError('Microphone permission required for live speech recognition.');
        } else {
          console.warn(`[Transcription] Speech recognition notice: ${event.error}`);
        }
      };

      recognition.onend = () => {
        // Resilient auto-restart on speech pause or silence timeout by spawning a fresh instance
        if (isTranscribingRef.current && !isAudioMutedRef.current) {
          restartTimerRef.current = setTimeout(() => {
            if (isTranscribingRef.current && !isAudioMutedRef.current) {
              restartRecognitionSession();
            }
          }, 80);
        } else {
          setIsTranscribing(false);
        }
      };

      recognition.start();
      return true;
    } catch (err) {
      console.warn('[Transcription] Session restart notice:', err.message);
      if (isTranscribingRef.current && !isAudioMutedRef.current) {
        restartTimerRef.current = setTimeout(() => {
          if (isTranscribingRef.current && !isAudioMutedRef.current) {
            restartRecognitionSession();
          }
        }, 300);
      }
      return false;
    }
  }, [isSupported, meetingId, userName]);

  const startTranscription = useCallback((lang = 'en-IN', onCaptionBroadcast = null) => {
    setTranscriptionError('');
    const targetLang = lang || 'en-IN';
    currentLangRef.current = targetLang;
    if (typeof onCaptionBroadcast === 'function') {
      broadcastCallbackRef.current = onCaptionBroadcast;
    }

    if (!isSupported) {
      setTranscriptionError(
        'Speech-to-text requires Web Speech API (supported in Google Chrome, Chromium, Edge, Safari). No browser SpeechRecognition detected.'
      );
      return false;
    }

    isTranscribingRef.current = true;
    setIsTranscribing(true);

    return restartRecognitionSession();
  }, [isSupported, restartRecognitionSession]);

  const setLanguage = useCallback((lang) => {
    if (!lang) return;
    currentLangRef.current = lang;
    if (isTranscribingRef.current && !isAudioMutedRef.current) {
      restartRecognitionSession();
    }
  }, [restartRecognitionSession]);

  const stopTranscription = useCallback(() => {
    isTranscribingRef.current = false;
    if (broadcastTimerRef.current) {
      clearTimeout(broadcastTimerRef.current);
      broadcastTimerRef.current = null;
    }
    teardownActiveRecognition();
    setIsTranscribing(false);
    setInterimText('');
  }, []);

  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setInterimText('');
  }, []);

  useEffect(() => {
    return () => {
      isTranscribingRef.current = false;
      if (broadcastTimerRef.current) {
        clearTimeout(broadcastTimerRef.current);
        broadcastTimerRef.current = null;
      }
      teardownActiveRecognition();
    };
  }, []);

  return {
    isTranscribing,
    isSupported,
    transcripts,
    interimText,
    transcriptionError,
    clearTranscriptionError: () => setTranscriptionError(''),
    startTranscription,
    stopTranscription,
    setLanguage,
    clearTranscripts,
    addExternalTranscript: (entry) => {
      if (!entry || !entry.text) return;
      setTranscripts((prev) => {
        if (prev.some((t) => t.id === entry.id)) return prev;
        return [...prev, entry];
      });
    },
  };
};

export default useMeetingTranscription;
