import { useState, useRef, useEffect, useCallback } from 'react';
import { meetingService } from '../services/meetingService.js';

export const useMeetingRecorder = (meetingId, meetingTitle = 'Meeting') => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingStatus, setRecordingStatus] = useState('idle'); // 'idle' | 'recording' | 'stopped' | 'error'
  const [recordingError, setRecordingError] = useState('');
  const [lastSavedRecording, setLastSavedRecording] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);
  const startTimeRef = useRef(null);

  const isSupported = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined';

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = useCallback(async () => {
    setRecordingError('');

    if (!isSupported) {
      setRecordingError(
        'MediaRecorder is not supported in this browser. Please use a modern Chromium-based browser, Firefox, or Safari.'
      );
      setRecordingStatus('error');
      return false;
    }

    try {
      // Prompt user to select screen/tab to capture actual meeting audio & video
      let captureStream = null;
      if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
        captureStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            displaySurface: 'browser',
          },
          audio: true,
        });
      } else {
        throw new Error('Screen capture displayMedia is not available in this browser context.');
      }

      streamRef.current = captureStream;
      chunksRef.current = [];

      // Determine best supported mime type
      const possibleTypes = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const mimeType = possibleTypes.find((t) => window.MediaRecorder.isTypeSupported(t)) || '';

      const recorder = new MediaRecorder(captureStream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopTimer();
        setIsRecording(false);
        setRecordingStatus('stopped');

        // Stop all media tracks
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }

        const actualDuration = Math.round((Date.now() - (startTimeRef.current || Date.now())) / 1000);

        if (chunksRef.current.length > 0) {
          const recordedBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType || 'video/webm',
          });

          // Trigger download of actual video recording
          const downloadUrl = URL.createObjectURL(recordedBlob);
          const safeTitle = (meetingTitle || 'Meeting').replace(/[^a-zA-Z0-9_-]/g, '_');
          const fileName = `MeetFlow_${safeTitle}_${new Date().toISOString().slice(0, 10)}.webm`;

          const a = document.createElement('a');
          a.style.display = 'none';
          a.href = downloadUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(downloadUrl);
          }, 1000);

          // Store recording metadata in backend
          const metadata = {
            id: 'rec_' + Date.now(),
            title: `Recording of ${meetingTitle}`,
            duration: actualDuration,
            size: recordedBlob.size,
            mimeType: recorder.mimeType || 'video/webm',
            blobUrl: downloadUrl,
            createdAt: new Date().toISOString(),
          };

          try {
            if (meetingId) {
              await meetingService.saveRecording(meetingId, metadata);
            }
          } catch (e) {
            console.warn('[MeetingRecorder] Save metadata notice:', e.message);
          }

          setLastSavedRecording(metadata);
        }
      };

      // Handle user clicking "Stop sharing" in native browser bar
      captureStream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        };
      });

      recorder.start(1000); // 1-second timeslices
      startTimeRef.current = Date.now();
      setIsRecording(true);
      setRecordingStatus('recording');
      setRecordingDuration(0);

      timerRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);

      return true;
    } catch (err) {
      console.warn('[MeetingRecorder] Start failed:', err);
      if (err.name === 'NotAllowedError') {
        setRecordingError('Recording permission was dismissed or denied by user.');
      } else {
        setRecordingError(err.message || 'Failed to initialize screen recording.');
      }
      setRecordingStatus('error');
      setIsRecording(false);
      stopTimer();
      return false;
    }
  }, [isSupported, meetingId, meetingTitle]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    stopTimer();
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return {
    isRecording,
    recordingDuration,
    recordingStatus,
    recordingError,
    clearRecordingError: () => setRecordingError(''),
    lastSavedRecording,
    isSupported,
    startRecording,
    stopRecording,
  };
};

export default useMeetingRecorder;
