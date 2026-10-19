import { useState, useRef, useEffect, useCallback } from 'react';
import { meetingService } from '../services/meetingService.js';

export const useMeetingTranscription = (meetingId, userName = 'Participant') => {
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcripts, setTranscripts] = useState([]);
  const [interimText, setInterimText] = useState('');
  const [transcriptionError, setTranscriptionError] = useState('');

  const recognitionRef = useRef(null);
  const isTranscribingRef = useRef(false);

  // Check Web Speech API support
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSupported = Boolean(SpeechRecognition);

  const startTranscription = useCallback((lang = 'en-US', onCaptionBroadcast = null) => {
    setTranscriptionError('');

    if (!isSupported) {
      setTranscriptionError(
        'Speech-to-text requires Web Speech API (supported in Google Chrome, Chromium, Edge, Safari). No browser SpeechRecognition detected.'
      );
      return false;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang || 'en-US';

      recognition.onstart = () => {
        setIsTranscribing(true);
        isTranscribingRef.current = true;
      };

      recognition.onresult = (event) => {
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript?.trim();

          if (!text) continue;

          if (res.isFinal) {
            const newEntry = {
              id: 'ts_' + Date.now() + Math.random().toString(36).substring(2, 6),
              speaker: userName || 'Speaker',
              text,
              timestamp: new Date().toISOString(),
              language: lang || 'en-US',
            };

            if (typeof onCaptionBroadcast === 'function') {
              onCaptionBroadcast(text, true, lang || 'en-US');
            }

            setTranscripts((prev) => {
              const updated = [...prev, newEntry];
              // Background persist to server
              if (meetingId) {
                meetingService.saveTranscripts(meetingId, [newEntry]).catch((err) => {
                  console.warn('[Transcription] Auto-save notice:', err.message);
                });
              }
              return updated;
            });
            setInterimText('');
          } else {
            currentInterim += (currentInterim ? ' ' : '') + text;
            if (typeof onCaptionBroadcast === 'function' && currentInterim) {
              onCaptionBroadcast(currentInterim, false, lang || 'en-US');
            }
          }
        }

        setInterimText(currentInterim);
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech') {
          // Normal silence, don't crash
          return;
        }
        if (event.error === 'not-allowed') {
          setTranscriptionError('Microphone permission was denied for speech recognition.');
        } else {
          setTranscriptionError(`Speech recognition notice: ${event.error}`);
        }
      };

      recognition.onend = () => {
        // If continuous was intended and user didn't explicitly stop, restart
        if (isTranscribingRef.current) {
          try {
            recognition.start();
          } catch (e) {
            setIsTranscribing(false);
            isTranscribingRef.current = false;
          }
        } else {
          setIsTranscribing(false);
        }
      };

      recognition.start();
      return true;
    } catch (err) {
      console.warn('[Transcription] Start failed:', err);
      setTranscriptionError(err.message || 'Failed to start speech recognition.');
      setIsTranscribing(false);
      isTranscribingRef.current = false;
      return false;
    }
  }, [isSupported, meetingId, userName]);

  const stopTranscription = useCallback(() => {
    isTranscribingRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }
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
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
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
    clearTranscripts,
    addExternalTranscript: (entry) => setTranscripts((prev) => [...prev, entry]),
  };
};

export default useMeetingTranscription;
