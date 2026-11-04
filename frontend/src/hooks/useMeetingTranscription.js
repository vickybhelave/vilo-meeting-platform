import { useState, useRef, useEffect, useCallback } from 'react';
import { meetingService } from '../services/meetingService.js';

export const useMeetingTranscription = (
  meetingId,
  userName = 'Participant',
  isAudioMuted = false,
  participantNames = [],
  onTranscriptProduced = null,
  externalTranscripts = [],
  localStream = null,
  sendAudioChunk = null
) => {
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcripts, setTranscripts] = useState([]);
  const [interimText, setInterimText] = useState('');
  const [transcriptionError, setTranscriptionError] = useState('');
  const [currentLanguage, setCurrentLanguage] = useState('multilingual');
  const [audioDiagnostics, setAudioDiagnostics] = useState({
    chunksSent: 0,
    chunksProcessed: 0,
    failedChunks: [],
    completenessScore: 100,
  });

  const recognitionRef = useRef(null);
  const isTranscribingRef = useRef(false);
  const currentLangRef = useRef('multilingual');
  const participantNamesRef = useRef(participantNames);
  const broadcastCallbackRef = useRef(null);
  const onTranscriptProducedRef = useRef(onTranscriptProduced);
  const lastBroadcastTimeRef = useRef(0);
  const broadcastTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const isAudioMutedRef = useRef(isAudioMuted);
  const localStreamRef = useRef(localStream);
  const sendAudioChunkRef = useRef(sendAudioChunk);

  // Audio Chunking & MediaRecorder references
  const mediaRecorderRef = useRef(null);
  const chunkSeqRef = useRef(0);
  const chunkIntervalTimerRef = useRef(null);
  const pendingAudioChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const speechDetectedRef = useRef(false);
  const vadIntervalRef = useRef(null);
  const rateLimitCooldownUntilRef = useRef(0);

  useEffect(() => {
    participantNamesRef.current = participantNames;
  }, [participantNames]);

  useEffect(() => {
    onTranscriptProducedRef.current = onTranscriptProduced;
  }, [onTranscriptProduced]);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    sendAudioChunkRef.current = sendAudioChunk;
  }, [sendAudioChunk]);

  // Load existing meeting conversation transcripts on mount or meetingId change
  useEffect(() => {
    if (!meetingId) return;
    let isMounted = true;
    meetingService
      .getTranscripts(meetingId)
      .then((history) => {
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
      })
      .catch((e) => {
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

  // Handle Mute/Unmute State Synchronization
  useEffect(() => {
    isAudioMutedRef.current = isAudioMuted;
    if (isAudioMuted && isTranscribingRef.current) {
      // User muted: pause speech recognition and audio chunk recording
      stopAudioChunkRecorder();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.abort();
        } catch (e) {}
        recognitionRef.current = null;
      }
      setInterimText('');
    } else if (!isAudioMuted && isTranscribingRef.current) {
      // User unmuted: resume immediately
      if (!recognitionRef.current) {
        restartRecognitionSession();
      }
      startAudioChunkRecorder();
    }
  }, [isAudioMuted]);

  // Check Web Speech API support across Chrome, Chromium, Edge, and Safari
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSupported = Boolean(SpeechRecognition);

  // Helper to safely tear down active Web Speech recognition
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

  /**
   * Send audio chunk to backend STT engine (Sarvam Saaras V4 / Gemini Multimodal)
   * Converts Blob to Base64 and dispatches via Socket or REST with retry logic.
   */
  const processAndDispatchAudioChunk = useCallback(async (audioBlob, seqIndex) => {
    if (!audioBlob || audioBlob.size < 800 || !meetingId || isAudioMutedRef.current) {
      return;
    }

    const chunkId = `chk_${Date.now()}_${seqIndex}_${Math.random().toString(36).substring(2, 6)}`;
    const timestamp = new Date().toISOString();
    const mimeType = audioBlob.type || 'audio/webm';

    // Convert Blob to Base64
    const base64Audio = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result;
        if (typeof result === 'string') {
          const commaIndex = result.indexOf(',');
          resolve(commaIndex !== -1 ? result.substring(commaIndex + 1) : result);
        } else {
          resolve('');
        }
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(audioBlob);
    });

    if (!base64Audio) return;

    setAudioDiagnostics((prev) => ({
      ...prev,
      chunksSent: prev.chunksSent + 1,
    }));

    const chunkPayload = {
      meetingId,
      audioBase64: base64Audio,
      mimeType,
      speaker: userName || 'Participant',
      speakerId: userName || 'Participant',
      chunkId,
      sequenceIndex: seqIndex,
      timestamp,
      languageHint: currentLangRef.current || 'multilingual',
    };

    // Attempt 1: Fast streaming via Socket.IO
    if (typeof sendAudioChunkRef.current === 'function') {
      sendAudioChunkRef.current(chunkPayload, (ack) => {
        if (ack?.rateLimited) {
          rateLimitCooldownUntilRef.current = Date.now() + 10000;
        }

        if (ack?.queued) {
          // Chunk is durably preserved in Write-Ahead Log on disk and queued for automatic background transcription
          setAudioDiagnostics((prev) => ({
            ...prev,
            queuedChunks: (prev.queuedChunks || 0) + 1,
            completenessScore: Math.round(((prev.chunksProcessed + 1) / Math.max(1, prev.chunksSent)) * 100),
          }));
          return;
        }

        if (ack?.success) {
          setAudioDiagnostics((prev) => ({
            ...prev,
            chunksProcessed: prev.chunksProcessed + 1,
            completenessScore: Math.round(((prev.chunksProcessed + 1) / Math.max(1, prev.chunksSent)) * 100),
          }));

          if (ack.segment && ack.segment.text) {
            setTranscripts((prev) => {
              if (prev.some((t) => t.id === ack.segment.id || t.chunkId === ack.segment.id)) return prev;
              const updated = [...prev, ack.segment];
              updated.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
              return updated;
            });
          }
        } else if (ack?.retryable && !ack?.rateLimited) {
          // Socket failed: Retry via HTTP REST API endpoint
          meetingService
            .transcribeAudioChunk(meetingId, chunkPayload)
            .then((res) => {
              if (res?.data?.rateLimited || res?.rateLimited) {
                rateLimitCooldownUntilRef.current = Date.now() + 15000;
              }
              const seg = res?.segment || res?.data?.segment;
              if (seg && seg.text) {
                setTranscripts((prev) => {
                  if (prev.some((t) => t.id === seg.id)) return prev;
                  const updated = [...prev, seg];
                  updated.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
                  return updated;
                });
              }
              setAudioDiagnostics((prev) => ({
                ...prev,
                chunksProcessed: prev.chunksProcessed + 1,
              }));
            })
            .catch((restErr) => {
              console.warn('[STT] REST chunk retry failed:', restErr.message);
              setAudioDiagnostics((prev) => ({
                ...prev,
                failedChunks: [...prev.failedChunks, { chunkId, seqIndex, error: restErr.message || 'API quota reached' }],
              }));
            });
        }
      });
    } else {
      // Fallback directly to REST API
      meetingService
        .transcribeAudioChunk(meetingId, chunkPayload)
        .then((res) => {
          if (res?.data?.rateLimited || res?.rateLimited) {
            rateLimitCooldownUntilRef.current = Date.now() + 15000;
          }
          const seg = res?.segment || res?.data?.segment;
          if (seg && seg.text) {
            setTranscripts((prev) => {
              if (prev.some((t) => t.id === seg.id)) return prev;
              const updated = [...prev, seg];
              updated.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
              return updated;
            });
          }
          setAudioDiagnostics((prev) => ({
            ...prev,
            chunksProcessed: prev.chunksProcessed + 1,
          }));
        })
        .catch((err) => {
          console.warn('[STT] Direct REST chunk upload failed:', err.message);
          setAudioDiagnostics((prev) => ({
            ...prev,
            failedChunks: [...prev.failedChunks, { chunkId, seqIndex, error: err.message || 'API quota reached' }],
          }));
        });
    }
  }, [meetingId, userName]);

  /**
   * Start MediaRecorder on participant's microphone audio track to stream chunks
   */
  const startAudioChunkRecorder = useCallback(() => {
    if (typeof window === 'undefined' || !window.MediaRecorder) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;

    const stream = localStreamRef.current;
    if (!stream) return;

    const audioTracks = stream.getAudioTracks().filter((t) => t.enabled && t.readyState === 'live');
    if (audioTracks.length === 0) return;

    const audioOnlyStream = new MediaStream(audioTracks);

    // Set up real-time Voice Activity Detection (VAD) to skip silent audio chunks
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          audioContextRef.current = new AudioCtx();
        }
        if (audioContextRef.current.state === 'suspended') {
          audioContextRef.current.resume().catch(() => {});
        }
        const source = audioContextRef.current.createMediaStreamSource(audioOnlyStream);
        const analyser = audioContextRef.current.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        speechDetectedRef.current = false;

        if (vadIntervalRef.current) clearInterval(vadIntervalRef.current);
        vadIntervalRef.current = setInterval(() => {
          if (!analyserRef.current || isAudioMutedRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avgEnergy = sum / dataArray.length;
          // Human voice energy threshold (speech typically > 10)
          if (avgEnergy > 10) {
            speechDetectedRef.current = true;
          }
        }, 150);
      }
    } catch (e) {
      console.warn('[VAD Init] AudioContext analyser note:', e.message);
      speechDetectedRef.current = true;
    }

    // Pick best supported MIME format
    let options = {};
    if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
      options = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 64000 };
    } else if (MediaRecorder.isTypeSupported('audio/webm')) {
      options = { mimeType: 'audio/webm', audioBitsPerSecond: 64000 };
    } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
      options = { mimeType: 'audio/ogg;codecs=opus' };
    }

    try {
      const recorder = new MediaRecorder(audioOnlyStream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (!event.data || event.data.size < 800 || isAudioMutedRef.current) return;

        const hasSpeech = speechDetectedRef.current;
        speechDetectedRef.current = false; // Reset for next chunk

        // Skip dispatching if rate-limited cooldown is active
        if (Date.now() < rateLimitCooldownUntilRef.current) {
          return;
        }

        // If no speech was detected during the interval, skip calling Gemini to conserve free quota
        if (!hasSpeech) {
          return;
        }

        const currentSeq = chunkSeqRef.current++;
        processAndDispatchAudioChunk(event.data, currentSeq);
      };

      recorder.onerror = (err) => {
        console.warn('[MediaRecorder STT] Recorder notice:', err.message);
      };

      // 12.0 second chunks: optimal spoken sentences & stays comfortably within 5-15 RPM free tier limits
      recorder.start(12000);
    } catch (recorderErr) {
      console.warn('[MediaRecorder STT] Could not start audio recorder:', recorderErr.message);
    }
  }, [processAndDispatchAudioChunk]);

  /**
   * Stop MediaRecorder
   */
  const stopAudioChunkRecorder = useCallback(() => {
    if (chunkIntervalTimerRef.current) {
      clearInterval(chunkIntervalTimerRef.current);
      chunkIntervalTimerRef.current = null;
    }
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close().catch(() => {});
      } catch (e) {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    speechDetectedRef.current = false;

    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch (e) {}
      mediaRecorderRef.current = null;
    }
  }, []);

  // Instantiate Web Speech Recognition for instant 0ms interim local feedback
  const restartRecognitionSession = useCallback(() => {
    if (!isSupported || !isTranscribingRef.current || isAudioMutedRef.current) {
      return;
    }

    teardownActiveRecognition();

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      // Map language setting for browser SpeechRecognition
      let speechLang = 'en-IN';
      const current = currentLangRef.current || 'multilingual';
      if (current === 'hi' || current === 'hi-IN') speechLang = 'hi-IN';
      else if (current === 'mr' || current === 'mr-IN') speechLang = 'mr-IN';
      else if (current === 'en' || current === 'en-IN') speechLang = 'en-IN';
      else if (current === 'multilingual') speechLang = 'hi-IN'; // Devanagari captures Hindi/Marathi phonetics
      recognition.lang = speechLang;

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

        const processedFinal = finalChunk.trim();
        const processedInterim = currentInterim.trim();

        // 1. Process Finalized Sentence Chunk Immediately (verbatim without translation)
        if (processedFinal) {
          const newEntry = {
            id: 'ts_' + Date.now() + Math.random().toString(36).substring(2, 6),
            speaker: userName || 'Participant',
            text: processedFinal,
            timestamp: new Date().toISOString(),
            language: speechLang,
            isVerbatim: true,
          };

          if (broadcastTimerRef.current) {
            clearTimeout(broadcastTimerRef.current);
            broadcastTimerRef.current = null;
          }
          if (typeof broadcastCallbackRef.current === 'function') {
            broadcastCallbackRef.current(processedFinal, true, speechLang);
          }

          if (typeof onTranscriptProducedRef.current === 'function') {
            onTranscriptProducedRef.current(newEntry);
          }

          setTranscripts((prev) => {
            if (prev.some((t) => t.id === newEntry.id || (t.text === newEntry.text && Math.abs(new Date(t.timestamp) - new Date(newEntry.timestamp)) < 4000))) {
              return prev;
            }
            const updated = [...prev, newEntry];
            if (meetingId) {
              meetingService.saveTranscripts(meetingId, [newEntry]).catch((err) => {
                console.warn('[Transcription] Auto-save notice:', err.message);
              });
            }
            return updated;
          });
        }

        // 2. Process Interim (Live while speaking)
        setInterimText(processedInterim);

        if (processedInterim && typeof broadcastCallbackRef.current === 'function') {
          const now = Date.now();
          const timeSinceLast = now - lastBroadcastTimeRef.current;
          if (timeSinceLast > 90) {
            lastBroadcastTimeRef.current = now;
            broadcastCallbackRef.current(processedInterim, false, speechLang);
          } else if (!broadcastTimerRef.current) {
            broadcastTimerRef.current = setTimeout(() => {
              broadcastTimerRef.current = null;
              lastBroadcastTimeRef.current = Date.now();
              if (broadcastCallbackRef.current && processedInterim) {
                broadcastCallbackRef.current(processedInterim, false, speechLang);
              }
            }, 90 - timeSinceLast);
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        if (event.error === 'network') {
          console.warn('[Transcription] Web Speech network notice, auto-restarting...');
          return;
        }
        if (event.error === 'not-allowed') {
          setTranscriptionError('Microphone permission required for speech recognition.');
        } else {
          console.warn(`[Transcription] Speech recognition notice: ${event.error}`);
        }
      };

      recognition.onend = () => {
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

  // Start continuous transcription (Both audio chunks and local Web Speech)
  const startTranscription = useCallback(
    (lang = 'multilingual', onCaptionBroadcast = null) => {
      setTranscriptionError('');
      const targetLang = lang || 'multilingual';
      currentLangRef.current = targetLang;
      setCurrentLanguage(targetLang);

      if (typeof onCaptionBroadcast === 'function') {
        broadcastCallbackRef.current = onCaptionBroadcast;
      }

      isTranscribingRef.current = true;
      setIsTranscribing(true);

      // Start Web Speech for interim preview if available
      restartRecognitionSession();

      // Start high-fidelity audio chunk streaming to backend (Sarvam / Gemini)
      startAudioChunkRecorder();

      return true;
    },
    [restartRecognitionSession, startAudioChunkRecorder]
  );

  // Switch language mode (Hindi, Marathi, English, Hinglish, Bhojpuri, Multilingual)
  const setLanguage = useCallback(
    (lang) => {
      if (!lang) return;
      currentLangRef.current = lang;
      setCurrentLanguage(lang);
      if (isTranscribingRef.current && !isAudioMutedRef.current) {
        restartRecognitionSession();
      }
    },
    [restartRecognitionSession]
  );

  // Stop transcription
  const stopTranscription = useCallback(() => {
    isTranscribingRef.current = false;
    if (broadcastTimerRef.current) {
      clearTimeout(broadcastTimerRef.current);
      broadcastTimerRef.current = null;
    }
    teardownActiveRecognition();
    stopAudioChunkRecorder();
    setIsTranscribing(false);
    setInterimText('');
  }, [stopAudioChunkRecorder]);

  // Clear transcripts
  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setInterimText('');
    setAudioDiagnostics({
      chunksSent: 0,
      chunksProcessed: 0,
      failedChunks: [],
      completenessScore: 100,
    });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isTranscribingRef.current = false;
      if (broadcastTimerRef.current) {
        clearTimeout(broadcastTimerRef.current);
        broadcastTimerRef.current = null;
      }
      teardownActiveRecognition();
      stopAudioChunkRecorder();
    };
  }, [stopAudioChunkRecorder]);

  return {
    isTranscribing,
    isSupported,
    transcripts,
    interimText,
    transcriptionError,
    currentLanguage,
    audioDiagnostics,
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
