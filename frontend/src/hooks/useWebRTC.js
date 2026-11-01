import { useState, useRef, useEffect, useCallback } from 'react';
import { getSocket, connectSocket } from '../services/socket.js';
import { meetingService } from '../services/meetingService.js';
import { rtcConfiguration } from '../utils/webrtcConfig.js';
import soundService from '../services/soundService.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import videoEffectsService from '../services/videoEffectsService.js';

// Fallback audio track (synthetic silence) to prevent WebRTC stream crashes
const createSilentAudioTrack = () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    const ctx = new AudioContextClass();
    const dst = ctx.createMediaStreamDestination();
    // Zero-filled buffer ensures 100% pure digital silence (zero oscillator, zero buzzing, zero feedback)
    const buffer = ctx.createBuffer(1, ctx.sampleRate || 44100, ctx.sampleRate || 44100);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0; // Pure digital silence
    source.connect(gain);
    gain.connect(dst);
    source.start();
    const track = dst.stream.getAudioTracks()[0];
    if (track) {
      track.enabled = false;
      track._isSilent = true;
    }
    return track;
  } catch {
    return null;
  }
};

// Fallback video track (synthetic canvas) to prevent WebRTC crashes when camera is unavailable
const createDummyVideoTrack = () => {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#1e1f20';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const stream = canvas.captureStream ? canvas.captureStream(10) : null;
    const track = stream ? stream.getVideoTracks()[0] : null;
    if (track) {
      track.enabled = false;
      track._isDummy = true;
    }
    return track;
  } catch {
    return null;
  }
};

export const useWebRTC = () => {
  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [remoteParticipants, setRemoteParticipants] = useState(new Map());
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isAudioLockedByHost, setIsAudioLockedByHost] = useState(false);
  const [isVideoLockedByHost, setIsVideoLockedByHost] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // 'connecting' | 'connected' | 'reconnecting' | 'failed'
  const [permissionError, setPermissionError] = useState(null);
  const [activeMeetingId, setActiveMeetingId] = useState(null);

  // Advanced Roles, Waiting Room & Meeting Controls state
  const [role, setRole] = useState('PARTICIPANT'); // 'HOST' | 'CO_HOST' | 'PARTICIPANT'
  const [inWaitingRoom, setInWaitingRoom] = useState(false);
  const [waitingRoomMessage, setWaitingRoomMessage] = useState('');
  const [waitingParticipants, setWaitingParticipants] = useState([]);
  const [isMeetingLocked, setIsMeetingLocked] = useState(false);
  const [meetingLockedError, setMeetingLockedError] = useState(null);
  const [screenShareAllowed, setScreenShareAllowed] = useState(true);
  const [chatAllowed, setChatAllowed] = useState(true);
  const [chatMessages, setChatMessages] = useState([]);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [participantReactions, setParticipantReactions] = useState(new Map());
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [localHandRaisedAt, setLocalHandRaisedAt] = useState(null);
  const [handRaisedAlert, setHandRaisedAlert] = useState(null); // { socketId, userName, timestamp }
  const [moderationNotice, setModerationNotice] = useState(null);
  const [removedFromMeeting, setRemovedFromMeeting] = useState(false);
  const [meetingEndedByHost, setMeetingEndedByHost] = useState(false);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState(null);
  const [activityToasts, setActivityToasts] = useState([]);

  // Phase 2: Waiting Room Runtime & Host Transfer
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);

  // Phase 3: WebRTC Connection Quality
  const [networkQuality, setNetworkQuality] = useState({ status: 'good', rtt: 42, packetLoss: 0, jitter: 4 });
  const [remoteQualityMap, setRemoteQualityMap] = useState(new Map());

  // Phase 5: Broadcasted Meeting Recording
  const [isMeetingRecorded, setIsMeetingRecorded] = useState(false);
  const [recordingStartedBy, setRecordingStartedBy] = useState(null);

  // Phase 6: Live Captions / Subtitles
  const [liveCaptions, setLiveCaptions] = useState([]);
  const [roomTranscripts, setRoomTranscripts] = useState([]);

  // Phase 8: Breakout Rooms
  const [breakoutRooms, setBreakoutRooms] = useState([]);
  const [activeBreakoutId, setActiveBreakoutId] = useState(null);
  const [activeBreakoutName, setActiveBreakoutName] = useState('');
  const [breakoutAssignments, setBreakoutAssignments] = useState({});
  const [breakoutAnnouncement, setBreakoutAnnouncement] = useState(null);
  const [breakoutOpenStatus, setBreakoutOpenStatus] = useState(false);

  // References to preserve state across renders
  const remoteParticipantsRef = useRef(new Map());
  useEffect(() => {
    remoteParticipantsRef.current = remoteParticipants;
  }, [remoteParticipants]);

  const addActivityToast = useCallback((toast) => {
    setActivityToasts((prev) => {
      if (prev.some((t) => t.id === toast.id)) return prev;
      const next = [...prev, toast];
      if (next.length > 5) next.shift();
      return next;
    });
  }, []);

  const dismissActivityToast = useCallback((toastId) => {
    setActivityToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // socketId => RTCPeerConnection
  const socketRef = useRef(null);
  const candidateQueuesRef = useRef(new Map()); // socketId => candidate[]
  const currentUserRef = useRef(null);
  const isScreenSharingRef = useRef(false);
  const activeMeetingIdRef = useRef(null);
  const sessionIdRef = useRef(null);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const sessionStartTimeRef = useRef(null);
  const [sessionStartTime, setSessionStartTime] = useState(null);
  const heartbeatTimerRef = useRef(null);

  // Visual Effects & Instagram Camera Filters State
  const [activeEffect, setActiveEffect] = useState({
    filterId: 'none',
    intensity: 100,
    adjustments: {
      brightness: 0,
      contrast: 0,
      saturation: 100,
      blurRadius: 4,
    },
  });
  const activeEffectRef = useRef(activeEffect);
  useEffect(() => {
    activeEffectRef.current = activeEffect;
  }, [activeEffect]);
  const rawCameraTrackRef = useRef(null);
  const processedVideoTrackRef = useRef(null);

  const roleRef = useRef(role);
  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  const isUserHostOrCoHost = useCallback(() => {
    const curRole = (roleRef.current || role || '').toString().toLowerCase().replace(/[-_]/g, '');
    const userRole = (currentUserRef.current?.role || '').toString().toLowerCase().replace(/[-_]/g, '');
    return curRole === 'host' || curRole === 'cohost' || userRole === 'host' || userRole === 'cohost';
  }, [role]);

  /**
   * Apply Camera Filter or Visual Adjustment to local camera and active WebRTC peers
   */
  const applyVideoEffect = useCallback(async (effectConfig) => {
    activeEffectRef.current = effectConfig;
    setActiveEffect(effectConfig);

    const rawTrack = rawCameraTrackRef.current || localStreamRef.current?.getVideoTracks().find((t) => !t._isViloProcessedEffect);
    if (!rawTrack || rawTrack.readyState === 'ended') {
      return;
    }

    const hasActive = videoEffectsService.hasActiveFilter(effectConfig);

    if (!hasActive) {
      videoEffectsService.stop();
      processedVideoTrackRef.current = null;

      // Restore raw track in localStream
      if (localStreamRef.current) {
        const audioTrack = localStreamRef.current.getAudioTracks()[0];
        const newStream = new MediaStream([audioTrack, rawTrack].filter(Boolean));
        localStreamRef.current = newStream;
        setLocalStream(newStream);
      }

      // Restore raw track on all active peer connection senders
      peersRef.current.forEach(async (pc) => {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => (s.track && s.track.kind === 'video') || (!s.track && s.kind === 'video'))
          || pc.getTransceivers().find((t) => t.receiver?.track?.kind === 'video')?.sender;
        if (videoSender) {
          try { await videoSender.replaceTrack(rawTrack); } catch (e) {}
        }
      });
    } else {
      // Start or update processing via canvas pipeline
      const processedTrack = await videoEffectsService.startProcessing(rawTrack, effectConfig);
      processedVideoTrackRef.current = processedTrack;

      if (localStreamRef.current && processedTrack) {
        const audioTrack = localStreamRef.current.getAudioTracks()[0];
        const newStream = new MediaStream([audioTrack, processedTrack].filter(Boolean));
        localStreamRef.current = newStream;
        setLocalStream(newStream);
      }

      peersRef.current.forEach(async (pc) => {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => (s.track && s.track.kind === 'video') || (!s.track && s.kind === 'video'))
          || pc.getTransceivers().find((t) => t.receiver?.track?.kind === 'video')?.sender;
        if (videoSender && processedTrack) {
          try { await videoSender.replaceTrack(processedTrack); } catch (e) {}
        }
      });
    }
  }, []);

  /**
   * Request browser camera and microphone permissions and get real local stream
   */
  /**
   * Request browser camera and microphone permissions and get real local stream
   */
  const startLocalMedia = useCallback(async ({ video = true, audio = true } = {}) => {
    try {
      setPermissionError(null);

      // Stop any existing tracks before acquiring new ones
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      let stream = null;
      try {
        if (navigator?.mediaDevices?.getUserMedia) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: video ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
              audio: audio ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
            });
          } catch (hdErr) {
            console.warn('[WebRTC] HD media constraints failed, trying basic constraints:', hdErr.message);
            stream = await navigator.mediaDevices.getUserMedia({
              video: Boolean(video),
              audio: Boolean(audio) ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
            });
          }
        }
      } catch (initialErr) {
        console.warn('[WebRTC] Combined media access failed, trying separate audio/video:', initialErr.message);
        let audioTrack = null;
        let videoTrack = null;

        if (audio) {
          try {
            const aStream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
            audioTrack = aStream.getAudioTracks()[0];
          } catch (aErr) {
            console.warn('[WebRTC] Audio fallback failed:', aErr.message);
            audioTrack = createSilentAudioTrack();
            setIsAudioMuted(true);
          }
        }

        if (video) {
          try {
            const vStream = await navigator.mediaDevices.getUserMedia({ video: true });
            videoTrack = vStream.getVideoTracks()[0];
          } catch (vErr) {
            console.warn('[WebRTC] Video fallback failed:', vErr.message);
            videoTrack = createDummyVideoTrack();
            setIsVideoMuted(true);
          }
        }

        const validTracks = [audioTrack, videoTrack].filter(Boolean);
        stream = new MediaStream(validTracks);
      }

      // Save raw camera track reference
      const acquiredVideoTrack = stream.getVideoTracks()[0];
      if (acquiredVideoTrack && !acquiredVideoTrack._isDummy) {
        rawCameraTrackRef.current = acquiredVideoTrack;

        // If an effect was already active, apply it to newly acquired camera track
        const currentEffect = activeEffectRef.current;
        const hasActiveEffect = videoEffectsService.hasActiveFilter(currentEffect);
        if (hasActiveEffect) {
          try {
            const processedTrack = await videoEffectsService.startProcessing(acquiredVideoTrack, currentEffect);
            if (processedTrack) {
              processedVideoTrackRef.current = processedTrack;
              const audioTrack = stream.getAudioTracks()[0];
              stream = new MediaStream([audioTrack, processedTrack].filter(Boolean));
            }
          } catch (fxErr) {
            console.warn('[WebRTC] Error applying filter to newly acquired camera media:', fxErr);
          }
        }
      }

      localStreamRef.current = stream;
      setLocalStream(stream);

      // Sync new tracks to all existing peer connections
      if (peersRef.current.size > 0) {
        peersRef.current.forEach((pc) => {
          stream.getTracks().forEach((track) => {
            const senders = pc.getSenders();
            const existingSender = senders.find((s) => s.track && s.track.kind === track.kind);
            if (existingSender) {
              existingSender.replaceTrack(track);
            } else {
              pc.addTrack(track, stream);
            }
          });
        });
      }

      // Verify track states
      const audioTrack = stream.getAudioTracks()[0];
      const videoTrack = stream.getVideoTracks()[0];

      setIsAudioMuted(audioTrack ? !audioTrack.enabled : true);
      setIsVideoMuted(videoTrack ? !videoTrack.enabled : true);

      return stream;
    } catch (err) {
      console.error('[WebRTC] getUserMedia error:', err);
      let errMsg = 'Failed to access camera and microphone.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errMsg = 'Permission denied. Please grant camera and microphone access in browser settings.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errMsg = 'No camera or microphone device found on this system.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        errMsg = 'Camera or microphone is already in use by another application.';
      }
      setPermissionError(errMsg);
      // Fallback empty stream
      const emptyStream = new MediaStream();
      localStreamRef.current = emptyStream;
      setLocalStream(emptyStream);
      setIsAudioMuted(true);
      setIsVideoMuted(true);
      return emptyStream;
    }
  }, []);

  /**
   * Stop local media tracks
   */
  const stopLocalMedia = useCallback(() => {
    videoEffectsService.destroy();
    processedVideoTrackRef.current = null;
    rawCameraTrackRef.current = null;
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setIsScreenSharing(false);
      isScreenSharingRef.current = false;
      setScreenStream(null);
    }
  }, []);

  /**
   * Leave Meeting and clean up all connections and media
   */
  const leaveMeeting = useCallback(() => {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    sessionIdRef.current = null;
    setCurrentSessionId(null);
    sessionStartTimeRef.current = null;
    setSessionStartTime(null);

    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('leave-room', { meetingId: activeMeetingId });
      socketRef.current.removeAllListeners();
    }

    peersRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch (e) {
        // Ignore
      }
    });
    peersRef.current.clear();
    candidateQueuesRef.current.clear();

    stopLocalMedia();
    setRemoteParticipants(new Map());
    setActiveMeetingId(null);
    setConnectionStatus('connecting');
    setInWaitingRoom(false);
  }, [activeMeetingId, stopLocalMedia]);

  const leaveMeetingRef = useRef(leaveMeeting);
  useEffect(() => {
    leaveMeetingRef.current = leaveMeeting;
  }, [leaveMeeting]);

  /**
   * Toggle local microphone (mute/unmute) with resilient hardware and fallback handling
   */
  const toggleAudio = useCallback(async () => {
    try {
      // Permission check: if host locked audio for participants and self is not host/co-host
      if (isAudioMuted && isAudioLockedByHost && !isUserHostOrCoHost()) {
        setModerationNotice('Host has muted participants. You cannot unmute right now.');
        return;
      }

      let stream = localStreamRef.current;
      let audioTrack = stream ? stream.getAudioTracks()[0] : null;

      if (isAudioMuted) {
        // User wants to UNMUTE (Turn Mic ON)
        const isSyntheticOrDead = !audioTrack || audioTrack.readyState === 'ended' || audioTrack._isSilent;
        if (isSyntheticOrDead) {
          try {
            const newStream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
            const newTrack = newStream.getAudioTracks()[0];
            if (newTrack) {
              if (audioTrack) {
                try { audioTrack.stop(); } catch (e) {}
                if (stream) stream.removeTrack(audioTrack);
              }
              if (!stream) {
                stream = new MediaStream([newTrack]);
                localStreamRef.current = stream;
              } else {
                stream.addTrack(newTrack);
              }
              audioTrack = newTrack;
            }
          } catch (micErr) {
            console.warn('[WebRTC] Microphone hardware acquisition failed:', micErr.message);
            if (!audioTrack) {
              audioTrack = createSilentAudioTrack();
              if (audioTrack) {
                if (!stream) {
                  stream = new MediaStream([audioTrack]);
                  localStreamRef.current = stream;
                } else {
                  stream.addTrack(audioTrack);
                }
              }
            }
          }
        }

        // Only unmute if we successfully have a live real microphone track
        const hasLiveRealTrack = audioTrack && !audioTrack._isSilent && audioTrack.readyState === 'live';
        if (hasLiveRealTrack) {
          audioTrack.enabled = true;
          setIsAudioMuted(false);
        } else {
          // Keep muted if hardware mic access was not granted
          if (audioTrack) {
            audioTrack.enabled = false;
          }
          setIsAudioMuted(true);
        }

        peersRef.current.forEach((pc) => {
          const senders = pc.getSenders();
          const audioSender = senders.find((s) => s.track && s.track.kind === 'audio');
          if (audioSender && audioTrack) {
            audioSender.replaceTrack(audioTrack);
          } else if (audioTrack && stream) {
            try { pc.addTrack(audioTrack, stream); } catch (e) {}
          }
        });

        const updatedStream = new MediaStream(stream ? stream.getTracks() : []);
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);

        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('toggle-audio', {
            meetingId: activeMeetingIdRef.current || activeMeetingId,
            audioEnabled: Boolean(hasLiveRealTrack),
          });
        }
      } else {
        // User wants to MUTE (Turn Mic OFF)
        if (audioTrack) {
          audioTrack.enabled = false;
        }
        setIsAudioMuted(true);

        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('toggle-audio', {
            meetingId: activeMeetingIdRef.current || activeMeetingId,
            audioEnabled: false,
          });
        }
      }
    } catch (err) {
      console.error('[WebRTC] toggleAudio error:', err);
      setIsAudioMuted((prev) => !prev);
    }
  }, [activeMeetingId, isAudioMuted, isAudioLockedByHost, isUserHostOrCoHost]);

  /**
   * Force Mute local microphone (invoked when host mutes this participant)
   */
  const forceMuteAudio = useCallback(() => {
    if (isUserHostOrCoHost()) return;
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = false;
      }
    }
    setIsAudioMuted(true);
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('toggle-audio', {
        meetingId: activeMeetingIdRef.current || activeMeetingId,
        audioEnabled: false,
      });
    }
  }, [activeMeetingId, isUserHostOrCoHost]);

  /**
   * Force Stop local camera (invoked when host stops this participant's video)
   */
  const forceStopVideo = useCallback(() => {
    if (isUserHostOrCoHost()) return;
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = false;
      }
    }
    setIsVideoMuted(true);
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('toggle-video', {
        meetingId: activeMeetingIdRef.current || activeMeetingId,
        videoEnabled: false,
      });
    }
  }, [activeMeetingId, isUserHostOrCoHost]);

  /**
   * Toggle local camera (on/off) with resilient hardware and fallback handling
   */
  const toggleVideo = useCallback(async () => {
    try {
      // Permission check: if host locked video for participants and self is not host/co-host
      if (isVideoMuted && isVideoLockedByHost && !isUserHostOrCoHost()) {
        setModerationNotice('Host has disabled cameras for participants.');
        return;
      }

      let stream = localStreamRef.current;
      let videoTrack = stream ? stream.getVideoTracks()[0] : null;

      if (isVideoMuted) {
        // User wants to TURN CAMERA ON
        if (!videoTrack || videoTrack.readyState === 'ended' || videoTrack._isDummy) {
          try {
            const newStream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            });
            const newTrack = newStream.getVideoTracks()[0];
            if (newTrack) {
              if (!stream) {
                stream = new MediaStream([newTrack]);
                localStreamRef.current = stream;
              } else {
                if (videoTrack) stream.removeTrack(videoTrack);
                stream.addTrack(newTrack);
              }
              videoTrack = newTrack;
            }
          } catch (camErr) {
            console.warn('[WebRTC] HD Camera failed, trying basic video:', camErr.message);
            try {
              const basicStream = await navigator.mediaDevices.getUserMedia({ video: true });
              const basicTrack = basicStream.getVideoTracks()[0];
              if (basicTrack) {
                if (!stream) {
                  stream = new MediaStream([basicTrack]);
                  localStreamRef.current = stream;
                } else {
                  if (videoTrack) stream.removeTrack(videoTrack);
                  stream.addTrack(basicTrack);
                }
                videoTrack = basicTrack;
              }
            } catch (basicErr) {
              console.warn('[WebRTC] Basic camera failed:', basicErr.message);
              let errMsg = 'Failed to access camera.';
              if (basicErr.name === 'NotAllowedError' || basicErr.name === 'PermissionDeniedError') {
                errMsg = 'Camera permission was denied. Please allow camera in browser site settings.';
              } else if (basicErr.name === 'NotFoundError' || basicErr.name === 'DevicesNotFoundError') {
                errMsg = 'No camera found on this computer.';
              } else if (basicErr.name === 'NotReadableError' || basicErr.name === 'TrackStartError') {
                errMsg = 'Camera is already in use by another application.';
              }
              setModerationNotice(errMsg);
              setIsVideoMuted(true);
              return;
            }
          }
        }

        if (videoTrack) {
          rawCameraTrackRef.current = videoTrack;

          // If effect was active, reapply filter to new camera track
          const currentEffect = activeEffectRef.current;
          const hasActiveEffect = videoEffectsService.hasActiveFilter(currentEffect);
          if (hasActiveEffect) {
            try {
              const processedTrack = await videoEffectsService.startProcessing(videoTrack, currentEffect);
              if (processedTrack) {
                processedVideoTrackRef.current = processedTrack;
                videoTrack = processedTrack;
                const audioTrack = stream ? stream.getAudioTracks()[0] : null;
                stream = new MediaStream([audioTrack, processedTrack].filter(Boolean));
              }
            } catch (fxErr) {
              console.warn('[WebRTC] Error reapplying video filter on camera on:', fxErr);
            }
          }

          videoTrack.enabled = true;
        }

        for (const [remoteSocketId, pc] of peersRef.current.entries()) {
          const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
          const videoTransceiver = transceivers.find((t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video');
          if (videoTransceiver && videoTransceiver.direction !== 'sendrecv') {
            videoTransceiver.direction = 'sendrecv';
          }

          const senders = pc.getSenders();
          const videoSender = senders.find((s) => (s.track && s.track.kind === 'video') || (!s.track && s.kind === 'video'))
            || videoTransceiver?.sender;

          if (videoSender && videoTrack) {
            try {
              await videoSender.replaceTrack(videoTrack);
            } catch (e) {
              try { pc.addTrack(videoTrack, stream); } catch (err2) {}
            }
          } else if (videoTrack && stream) {
            try { pc.addTrack(videoTrack, stream); } catch (e) {}
          }

          // Trigger SDP renegotiation so remote peer immediately begins receiving live video stream
          try {
            if (pc.signalingState === 'stable') {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socketRef.current?.emit('webrtc-offer', {
                to: remoteSocketId,
                offer,
              });
            }
          } catch (offerErr) {
            console.warn('[WebRTC] Camera toggle offer renegotiation note:', offerErr.message);
          }
        }

        const updatedStream = new MediaStream(stream ? stream.getTracks() : []);
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);
        setIsVideoMuted(false);

        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('toggle-video', {
            meetingId: activeMeetingIdRef.current || activeMeetingId,
            videoEnabled: true,
          });
        }
      } else {
        // User wants to TURN CAMERA OFF
        videoEffectsService.stop();
        processedVideoTrackRef.current = null;
        if (videoTrack) {
          videoTrack.enabled = false;
        }

        peersRef.current.forEach(async (pc) => {
          const videoSender = pc.getSenders().find((s) => (s.track && s.track.kind === 'video') || (!s.track && s.kind === 'video'))
            || pc.getTransceivers().find((t) => t.receiver?.track?.kind === 'video')?.sender;
          if (videoSender) {
            try { await videoSender.replaceTrack(null); } catch (e) {}
          }
        });

        setIsVideoMuted(true);

        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('toggle-video', {
            meetingId: activeMeetingIdRef.current || activeMeetingId,
            videoEnabled: false,
          });
        }
      }
    } catch (err) {
      console.error('[WebRTC] toggleVideo error:', err);
      setIsVideoMuted((prev) => !prev);
    }
  }, [activeMeetingId, isVideoMuted, isVideoLockedByHost, isUserHostOrCoHost]);

  /**
   * Helper: Create Peer Connection for a specific remote socket
   */
  const createPeerConnection = useCallback((remoteSocketId, remoteUser) => {
    if (peersRef.current.has(remoteSocketId)) {
      return peersRef.current.get(remoteSocketId);
    }

    const pc = new RTCPeerConnection(rtcConfiguration);
    peersRef.current.set(remoteSocketId, pc);

    // 1. Add local media tracks to peer connection FIRST
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          pc.addTrack(track, localStreamRef.current);
        } catch (e) {
          console.warn('[WebRTC] addTrack initial error:', e);
        }
      });
    }

    // 2. Ensure audio and video transceivers exist so SDP offers/answers always include bidirectional m-lines
    const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
    const hasAudio = transceivers.some((t) => t.sender?.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio');
    const hasVideo = transceivers.some((t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video');

    if (!hasAudio) {
      try { pc.addTransceiver('audio', { direction: 'sendrecv' }); } catch (e) {}
    }
    if (!hasVideo) {
      try { pc.addTransceiver('video', { direction: 'sendrecv' }); } catch (e) {}
    }

    // ICE Candidate handler
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('webrtc-ice-candidate', {
          to: remoteSocketId,
          candidate: event.candidate,
        });
      }
    };

    // Remote Track handler
    pc.ontrack = (event) => {
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const existing = next.get(remoteSocketId) || {
          socketId: remoteSocketId,
          user: remoteUser || {},
          audioEnabled: true,
          videoEnabled: true,
          isScreenSharing: false,
        };

        // Combine all receiver tracks from this peer connection
        const allTracks = pc.getReceivers().map((r) => r.track).filter(Boolean);
        if (!allTracks.some((t) => t.id === event.track.id)) {
          allTracks.push(event.track);
        }

        const streamToUse = new MediaStream(allTracks);
        const hasVideo = allTracks.some((t) => t.kind === 'video' && t.readyState !== 'ended');
        const hasAudio = allTracks.some((t) => t.kind === 'audio' && t.readyState !== 'ended');

        next.set(remoteSocketId, {
          ...existing,
          stream: streamToUse,
          videoEnabled: hasVideo || existing.videoEnabled,
          audioEnabled: hasAudio || existing.audioEnabled,
          user: existing.user && Object.keys(existing.user).length > 0 ? existing.user : (remoteUser || existing.user),
        });
        return next;
      });
    };

    // Connection state monitor
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnectionStatus('connected');
      } else if (pc.connectionState === 'connecting') {
        setConnectionStatus('connecting');
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'reconnecting') {
        setConnectionStatus('reconnecting');
      } else if (pc.connectionState === 'failed') {
        setConnectionStatus('failed');
      }
    };

    return pc;
  }, []);

  /**
   * Start Screen Sharing using navigator.mediaDevices.getDisplayMedia
   */
  const startScreenShare = useCallback(async () => {
    try {
      if (isScreenSharingRef.current) return;
      if (!screenShareAllowed && !isUserHostOrCoHost()) {
        alert('The host has disabled participant screen sharing for this meeting.');
        return;
      }

      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: 'always',
        },
        audio: false,
      });

      screenStreamRef.current = screenStream;
      const screenTrack = screenStream.getVideoTracks()[0];

      if (!screenTrack) return;

      // Replace video track on all active peer connections
      peersRef.current.forEach((pc) => {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          videoSender.replaceTrack(screenTrack);
        }
      });

      setIsScreenSharing(true);
      isScreenSharingRef.current = true;
      setScreenStream(screenStream);

      if (socketRef.current) {
        socketRef.current.emit('toggle-screen-share', {
          meetingId: activeMeetingId,
          isScreenSharing: true,
        });
      }

      // Handle user stopping screen share via browser native UI button
      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch (err) {
      if (err.name !== 'NotAllowedError') {
        console.error('[WebRTC] getDisplayMedia error:', err);
      }
    }
  }, [screenShareAllowed, role, activeMeetingId]);

  /**
   * Stop Screen Sharing and revert back to camera stream
   */
  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }

    // Revert video sender track back to camera track or active processed effect track
    const activeVideoTrack = (processedVideoTrackRef.current && processedVideoTrackRef.current.readyState !== 'ended')
      ? processedVideoTrackRef.current
      : (rawCameraTrackRef.current || localStreamRef.current?.getVideoTracks()[0]);
    if (activeVideoTrack) {
      peersRef.current.forEach((pc) => {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => (s.track && s.track.kind === 'video') || (!s.track && s.kind === 'video'))
          || pc.getTransceivers().find((t) => t.receiver?.track?.kind === 'video')?.sender;
        if (videoSender) {
          videoSender.replaceTrack(activeVideoTrack);
        }
      });
    }

    setIsScreenSharing(false);
    isScreenSharingRef.current = false;
    setScreenStream(null);

    if (socketRef.current) {
      socketRef.current.emit('toggle-screen-share', {
        meetingId: activeMeetingId,
        isScreenSharing: false,
      });
    }
  }, [activeMeetingId]);

  /**
   * Toggle Hand Raise
   */
  const toggleRaiseHand = useCallback(() => {
    const nextState = !isHandRaised;
    const now = nextState ? Date.now() : null;
    setIsHandRaised(nextState);
    setLocalHandRaisedAt(now);
    if (socketRef.current) {
      socketRef.current.emit('raise-hand', {
        meetingId: activeMeetingId,
        isHandRaised: nextState,
      });
    }
  }, [isHandRaised, activeMeetingId]);

  /**
   * Lower all participants' raised hands
   */
  const lowerAllHands = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('lower-all-hands', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  /**
   * Send floating reaction (single reaction - burst disabled)
   */
  const sendReaction = useCallback((reaction) => {
    if (socketRef.current) {
      socketRef.current.emit('send-reaction', {
        meetingId: activeMeetingId,
        reaction,
        emoji: reaction,
        isBurst: false,
        burstCount: 1,
      });
    }
  }, [activeMeetingId]);

  /**
   * Send Chat message (public or private)
   */
  const sendChatMessage = useCallback(({ text, isPrivate = false, recipientSocketId = null, recipientUserId = null, recipientName = null }) => {
    if (!socketRef.current || !text?.trim()) return;

    // Client-side permission guard: non-host cannot send when chat is disabled
    if (!chatAllowed && !isUserHostOrCoHost()) {
      setModerationNotice('Chat has been disabled by the host.');
      return;
    }

    socketRef.current.emit('send-chat-message', {
      meetingId: activeMeetingId,
      message: {
        text: text.trim(),
        isPrivate,
        recipientSocketId,
        recipientUserId,
        recipientName,
        senderName: currentUserRef.current?.name,
        senderPhoto: currentUserRef.current?.profilePhoto,
      },
    });
  }, [activeMeetingId, chatAllowed, role]);

  const toggleChatPermission = useCallback((allowed) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('toggle-chat-permission', {
        meetingId: activeMeetingId,
        allowed,
      });
    }
  }, [activeMeetingId]);

  /**
   * Join live meeting session: connects socket and hooks up WebRTC signaling
   */
  const joinMeetingRoom = useCallback(async (meetingId, userProfile) => {
    // Generate fresh participant session ID for this join/rejoin attempt
    const freshSessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
    sessionIdRef.current = freshSessionId;
    setCurrentSessionId(freshSessionId);
    sessionStartTimeRef.current = null;
    setSessionStartTime(null);

    activeMeetingIdRef.current = meetingId;
    setActiveMeetingId(meetingId);
    const enrichedProfile = {
      ...userProfile,
      sessionId: freshSessionId,
    };
    currentUserRef.current = enrichedProfile;
    if (userProfile?.role) {
      setRole(userProfile.role);
      roleRef.current = userProfile.role;
    }

    const socket = connectSocket();
    socketRef.current = socket;
    setConnectionStatus('connecting');

    // Remove any prior listeners to avoid duplicate bindings on re-render / reconnect
    socket.removeAllListeners('connect');
    socket.removeAllListeners('disconnect');
    socket.removeAllListeners('waiting-room-status');
    socket.removeAllListeners('waiting-list-update');
    socket.removeAllListeners('admitted-to-meeting');
    socket.removeAllListeners('rejected-from-meeting');
    socket.removeAllListeners('meeting-locked-error');
    socket.removeAllListeners('meeting-error');
    socket.removeAllListeners('user-joined');
    socket.removeAllListeners('participant:joined');
    socket.removeAllListeners('webrtc-offer');
    socket.removeAllListeners('webrtc-answer');
    socket.removeAllListeners('webrtc-ice-candidate');
    socket.removeAllListeners('user-toggle-audio');
    socket.removeAllListeners('user-toggle-video');
    socket.removeAllListeners('user-toggle-screen-share');
    socket.removeAllListeners('raise-hand');
    socket.removeAllListeners('lower-hand');
    socket.removeAllListeners('user-left');
    socket.removeAllListeners('participant:left');
    socket.removeAllListeners('network-quality-update');
    socket.removeAllListeners('waiting-room-changed');
    socket.removeAllListeners('host-transferred');
    socket.removeAllListeners('recording:started');
    socket.removeAllListeners('recording:stopped');
    socket.removeAllListeners('caption:stream');
    socket.removeAllListeners('transcript:new');
    socket.removeAllListeners('transcript:history');
    socket.removeAllListeners('breakout:rooms-created');
    socket.removeAllListeners('breakout:assigned');
    socket.removeAllListeners('breakout:announcement');

    // Deduplication caches for joined/left events
    const processedEvents = new Set();
    const isEventProcessed = (evtKey) => {
      if (!evtKey) return false;
      if (processedEvents.has(evtKey)) return true;
      processedEvents.add(evtKey);
      if (processedEvents.size > 300) {
        const first = processedEvents.values().next().value;
        processedEvents.delete(first);
      }
      return false;
    };

    socket.on('connect', () => {
      setConnectionStatus('connected');
      if (activeMeetingIdRef.current && currentUserRef.current) {
        console.log('[WebRTC] Socket reconnected! Starting fresh session and rejoining room:', activeMeetingIdRef.current);
        const token = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;
        // Generate fresh participant session ID on reconnect/rejoin
        const freshRejoinSessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
        sessionIdRef.current = freshRejoinSessionId;
        setCurrentSessionId(freshRejoinSessionId);
        sessionStartTimeRef.current = null;
        setSessionStartTime(null);

        const updatedProfile = {
          ...currentUserRef.current,
          sessionId: freshRejoinSessionId,
        };
        currentUserRef.current = updatedProfile;

        socket.emit('join-room', {
          meetingId: activeMeetingIdRef.current,
          user: updatedProfile,
          token,
        });
      }
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
      sessionStartTimeRef.current = null;
      setSessionStartTime(null);
    });

    // 1. Waiting room notification
    socket.on('waiting-room-status', ({ inWaitingRoom: waiting, message }) => {
      setInWaitingRoom(Boolean(waiting));
      setWaitingRoomMessage(message || 'Please wait, the host will admit you shortly.');
      setConnectionStatus('connecting');
    });

    // Meeting errors & authentication rejection handler
    socket.on('meeting-error', ({ code, message, error }) => {
      const errMsg = message || error || 'Failed to join meeting.';
      setConnectionStatus('error');
      setPermissionError(errMsg);

      if (code === 'AUTH_REQUIRED' || code === 'AUTH_INVALID') {
        const fullPath = window.location.pathname + window.location.search;
        try {
          sessionStorage.setItem('vilo_redirect_url', fullPath);
        } catch (e) {}
        window.location.href = `/login?redirect=${encodeURIComponent(fullPath)}`;
      }
    });

    // 2. Waiting list update for Host & Co-Hosts
    socket.on('waiting-list-update', ({ waitingParticipants: list }) => {
      setWaitingParticipants(list || []);
    });

    // 3. Admitted to Meeting (from waiting room or direct join/rejoin)
    socket.on('admitted-to-meeting', async ({ role: authoritativeRole, isLocked, screenShareAllowed: ssAllowed, chatAllowed: chatPerm, audioLocked, videoLocked, participants, sessionId: admittedSessionId, heartbeatIntervalMs }) => {
      setInWaitingRoom(false);
      setWaitingRoomMessage('');
      if (authoritativeRole) {
        setRole(authoritativeRole);
        roleRef.current = authoritativeRole;
      }
      setIsMeetingLocked(Boolean(isLocked));
      setScreenShareAllowed(ssAllowed !== false);
      setChatAllowed(chatPerm !== false);
      if (!isUserHostOrCoHost()) {
        if (audioLocked) {
          setIsAudioLockedByHost(true);
          forceMuteAudio();
        }
        if (videoLocked) {
          setIsVideoLockedByHost(true);
          forceStopVideo();
        }
      }
      setConnectionStatus('connected');
      setSessionExpiredMessage(null);

      // Successfully admitted to live meeting! Start a fresh session timer at 00:00 immediately
      const activeSessionId = admittedSessionId || sessionIdRef.current || ('sess_' + Date.now());
      sessionIdRef.current = activeSessionId;
      setCurrentSessionId(activeSessionId);

      const sessionJoinTs = Date.now();
      sessionStartTimeRef.current = sessionJoinTs;
      setSessionStartTime(sessionJoinTs);

      // Play meeting start sound
      const startEvtId = `start_${activeMeetingIdRef.current || meetingId}_${activeSessionId}`;
      soundService.playMeetingStartSound(startEvtId);

      // Start periodic heartbeat presence ping to backend
      const intervalMs = heartbeatIntervalMs || 10000;
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
      }
      heartbeatTimerRef.current = setInterval(() => {
        if (socket.connected && activeMeetingIdRef.current) {
          socket.emit('meeting-heartbeat', {
            meetingId: activeMeetingIdRef.current,
            sessionId: sessionIdRef.current,
          });
        }
      }, intervalMs);

      // Request chat history
      socket.emit('get-chat-history', { meetingId });

      // Connect with existing participants (excluding self)
      for (const p of participants || []) {
        const { socketId, user } = p;
        if (!socketId || socketId === socket.id) continue;

        setRemoteParticipants((prev) => {
          const next = new Map(prev);
          const existing = next.get(socketId);
          let stream = existing?.stream;
          const pc = peersRef.current.get(socketId);
          if (pc) {
            const remoteTracks = pc.getReceivers().map((r) => r.track).filter(Boolean);
            if (remoteTracks.length > 0) {
              stream = new MediaStream(remoteTracks);
            }
          }
          next.set(socketId, {
            ...existing,
            socketId,
            user: user || existing?.user,
            stream: stream || existing?.stream || null,
            audioEnabled: user?.audioEnabled !== false,
            videoEnabled: user?.videoEnabled !== false,
            isScreenSharing: Boolean(user?.isScreenSharing),
          });
          return next;
        });

        // As newcomer, create offer for each existing participant
        const pc = createPeerConnection(socketId, user);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          socket.emit('webrtc-offer', {
            to: socketId,
            offer,
          });
        } catch (err) {
          console.error(`[WebRTC] Error creating offer for ${socketId}:`, err);
        }
      }
    });

    // 4. Rejected from Meeting
    socket.on('rejected-from-meeting', ({ message }) => {
      alert(message || 'The host has declined your request to join.');
      leaveMeeting();
      window.location.href = '/dashboard';
    });

    // 5. Meeting Locked Error
    socket.on('meeting-locked-error', ({ message }) => {
      alert(message || 'This meeting is locked by the host.');
      leaveMeeting();
      window.location.href = '/dashboard';
    });

    // 6. Another user joined room
    const handleParticipantJoined = ({ socketId, user, eventId, participantName }) => {
      if (!socketId || socket.id === socketId) return;

      const evtKey = eventId || `join_${socketId}_${user?.userId || ''}`;
      if (isEventProcessed(evtKey)) return;

      const pName = participantName || user?.name || 'A participant';
      const evtId = eventId || `join_${socketId}_${Date.now()}`;

      // Play short, soft, professional connection chime
      soundService.playParticipantJoinedSound(evtId);

      // Show participant's display name in activity notification toast
      addActivityToast({
        id: evtId,
        type: 'join',
        message: `${pName} joined the meeting`,
        timestamp: Date.now(),
      });

      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const existing = next.get(socketId);
        let stream = existing?.stream;
        const pc = peersRef.current.get(socketId);
        if (pc) {
          const remoteTracks = pc.getReceivers().map((r) => r.track).filter(Boolean);
          if (remoteTracks.length > 0) {
            stream = new MediaStream(remoteTracks);
          }
        }
        next.set(socketId, {
          ...existing,
          socketId,
          user: user || existing?.user,
          stream: stream || existing?.stream || null,
          audioEnabled: user?.audioEnabled !== false,
          videoEnabled: user?.videoEnabled !== false,
          isScreenSharing: Boolean(user?.isScreenSharing || existing?.isScreenSharing),
        });
        return next;
      });
    };

    socket.on('user-joined', handleParticipantJoined);
    socket.on('participant:joined', handleParticipantJoined);

    // 7. WebRTC Offer & Answer & ICE
    socket.on('webrtc-offer', async ({ from, offer }) => {
      const pc = createPeerConnection(from);

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));

        // Attach local tracks to the answer senders if needed
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((track) => {
            const senders = pc.getSenders();
            const sender = senders.find((s) => (s.track && s.track.kind === track.kind) || (!s.track && s.kind === track.kind))
              || pc.getTransceivers().find((t) => t.receiver?.track?.kind === track.kind)?.sender;
            if (sender && !sender.track) {
              try { sender.replaceTrack(track); } catch (e) {}
            }
          });
        }

        if (candidateQueuesRef.current.has(from)) {
          const queue = candidateQueuesRef.current.get(from);
          for (const cand of queue) {
            try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (e) {}
          }
          candidateQueuesRef.current.delete(from);
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc-answer', {
          to: from,
          answer,
        });

        // Ensure newly arrived remote tracks are in remoteParticipants state
        const remoteTracks = pc.getReceivers().map((r) => r.track).filter(Boolean);
        if (remoteTracks.length > 0) {
          const hasVideo = remoteTracks.some((t) => t.kind === 'video' && t.readyState !== 'ended');
          const hasAudio = remoteTracks.some((t) => t.kind === 'audio' && t.readyState !== 'ended');
          const newStream = new MediaStream(remoteTracks);
          setRemoteParticipants((prev) => {
            const next = new Map(prev);
            const p = next.get(from);
            if (p) {
              next.set(from, {
                ...p,
                stream: newStream,
                videoEnabled: hasVideo || p.videoEnabled,
                audioEnabled: hasAudio || p.audioEnabled,
              });
            }
            return next;
          });
        }
      } catch (err) {
        console.error('[WebRTC] Error handling offer:', err);
      }
    });

    socket.on('webrtc-answer', async ({ from, answer }) => {
      const pc = peersRef.current.get(from);
      if (pc) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));

          if (candidateQueuesRef.current.has(from)) {
            const queue = candidateQueuesRef.current.get(from);
            for (const cand of queue) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            candidateQueuesRef.current.delete(from);
          }

          // Ensure remote stream is synced into remoteParticipants
          const remoteTracks = pc.getReceivers().map((r) => r.track).filter(Boolean);
          if (remoteTracks.length > 0) {
            const hasVideo = remoteTracks.some((t) => t.kind === 'video' && t.readyState !== 'ended');
            const hasAudio = remoteTracks.some((t) => t.kind === 'audio' && t.readyState !== 'ended');
            const newStream = new MediaStream(remoteTracks);
            setRemoteParticipants((prev) => {
              const next = new Map(prev);
              const p = next.get(from);
              if (p) {
                next.set(from, {
                  ...p,
                  stream: newStream,
                  videoEnabled: hasVideo || p.videoEnabled,
                  audioEnabled: hasAudio || p.audioEnabled,
                });
              }
              return next;
            });
          }
        } catch (err) {
          console.error('[WebRTC] Error setting remote answer:', err);
        }
      }
    });

    socket.on('webrtc-ice-candidate', async ({ from, candidate }) => {
      const pc = peersRef.current.get(from);
      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.error('[WebRTC] Error adding ICE candidate:', err);
        }
      } else {
        if (!candidateQueuesRef.current.has(from)) {
          candidateQueuesRef.current.set(from, []);
        }
        candidateQueuesRef.current.get(from).push(candidate);
      }
    });

    // 8. Media state updates
    socket.on('user-toggle-audio', ({ socketId, audioEnabled }) => {
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const participant = next.get(socketId);
        if (participant) {
          next.set(socketId, { ...participant, audioEnabled });
        }
        return next;
      });
    });

    socket.on('user-toggle-video', ({ socketId, videoEnabled }) => {
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const participant = next.get(socketId);
        if (participant) {
          let stream = participant.stream;
          const pc = peersRef.current.get(socketId);
          if (pc) {
            const remoteTracks = pc.getReceivers().map((r) => r.track).filter(Boolean);
            if (remoteTracks.length > 0) {
              stream = new MediaStream(remoteTracks);
            }
          }
          next.set(socketId, {
            ...participant,
            videoEnabled,
            stream: stream || participant.stream,
          });
        }
        return next;
      });
    });

    socket.on('user-toggle-screen-share', ({ socketId, isScreenSharing }) => {
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const participant = next.get(socketId);
        if (participant) {
          next.set(socketId, { ...participant, isScreenSharing });
        }
        return next;
      });
    });

    // 9. Raise Hand
    const handleHandEvent = ({ socketId, isHandRaised: raised, userName, participantName, handRaisedAt, loweredByHost, eventId }) => {
      const isSelf = socket.id === socketId;
      if (isSelf && loweredByHost) {
        setIsHandRaised(false);
        setLocalHandRaisedAt(null);
      }

      const pName = userName || participantName || 'A participant';
      const evtId = eventId || `hand_${socketId}_${raised ? 'raised' : 'lowered'}_${Date.now()}`;

      if (raised && !isSelf) {
        // Play distinct, subtle hand raise chime for other participants
        soundService.playHandRaiseSound(evtId);

        // Show activity notification toast
        addActivityToast({
          id: evtId,
          type: 'hand',
          message: `${pName} raised their hand`,
          timestamp: Date.now(),
        });
      }

      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const participant = next.get(socketId);
        if (participant) {
          next.set(socketId, {
            ...participant,
            user: {
              ...participant.user,
              isHandRaised: raised,
              handRaisedAt: raised ? (handRaisedAt || participant.user?.handRaisedAt || Date.now()) : null,
            },
          });
        }
        return next;
      });
    };

    socket.on('user-raise-hand', handleHandEvent);
    socket.on('hand:raised', (data) => handleHandEvent({ ...data, isHandRaised: true }));
    socket.on('hand:lowered', (data) => handleHandEvent({ ...data, isHandRaised: false }));

    // 10. Reactions (Real-time synchronization for single emojis & bursts)
    socket.on('receive-reaction', (payload) => {
      const {
        reaction,
        emoji,
        userName,
        id,
        eventId,
        socketId,
        participantId,
        timestamp,
        isBurst,
        burstCount,
      } = payload || {};

      const reactionEmoji = emoji || reaction;
      if (!reactionEmoji) return;

      const reactionId = eventId || id || `react_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      setFloatingReactions((prev) => {
        // Prevent duplicate processing of the same event ID
        if (prev.some((r) => (r.eventId || r.id) === reactionId)) return prev;

        const newEntry = {
          id: reactionId,
          eventId: reactionId,
          reaction: reactionEmoji,
          emoji: reactionEmoji,
          userName: userName || 'Participant',
          socketId,
          participantId: participantId || socketId,
          timestamp: timestamp || Date.now(),
          isBurst: Boolean(isBurst),
          burstCount: isBurst ? (burstCount || 12) : 1,
        };

        // Maintain bounded queue to avoid unbounded growth
        return [...prev.slice(-39), newEntry];
      });

      if (socketId) {
        setParticipantReactions((prev) => {
          const next = new Map(prev);
          next.set(socketId, { reaction: reactionEmoji, id: reactionId });
          return next;
        });
      }

      // Safe fallback cleanup (ensures reactions finish their entire upward flight before state eviction)
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => (r.eventId || r.id) !== reactionId));
        if (socketId) {
          setParticipantReactions((prev) => {
            const next = new Map(prev);
            if (next.get(socketId)?.id === reactionId) {
              next.delete(socketId);
            }
            return next;
          });
        }
      }, isBurst ? 6000 : 5200);
    });

    // 10b. Host Hand Raised Notification
    socket.on('host-hand-raised-notification', ({ socketId, userName }) => {
      setHandRaisedAlert({ socketId, userName, timestamp: Date.now() });
    });

    // 11. Chat messages & history (Exclude system join/leave/hand-raise messages)
    socket.on('receive-chat-message', (msg) => {
      if (!msg || msg.type === 'system') return;
      const isSelf = (currentUserRef.current?.userId && msg.sender?.userId === currentUserRef.current.userId) || msg.socketId === socket.id;
      if (!isSelf) {
        const msgId = String(msg._id || msg.id || `${msg.timestamp}_${msg.sender?.userId || msg.sender?.name || msg.socketId}`);
        soundService.playMessageSound(msgId);
      }
      setChatMessages((prev) => [...prev, msg]);
    });

    socket.on('chat-history', ({ messages: history }) => {
      const filtered = (history || []).filter((m) => m && m.type !== 'system');
      setChatMessages(filtered);
    });

    // 12. Moderation Controls from Host & Session Expiration
    socket.on('session-expired', ({ reason, message }) => {
      console.warn('[WebRTC] Participant session expired:', reason, message);
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      setSessionExpiredMessage(message || 'Your previous meeting session has ended.');
      leaveMeeting();
    });

    socket.on('force-mute', (payload = {}) => {
      if (isUserHostOrCoHost()) {
        console.log('[WebRTC] Ignored force-mute: User is host/co-host');
        return;
      }
      setIsAudioLockedByHost(payload?.locked !== false);
      setModerationNotice('The host has muted your microphone.');
      forceMuteAudio();
    });

    socket.on('allow-unmute', () => {
      setIsAudioLockedByHost(false);
      setModerationNotice('The host has allowed participants to unmute.');
    });

    socket.on('force-stop-video', (payload = {}) => {
      if (isUserHostOrCoHost()) {
        console.log('[WebRTC] Ignored force-stop-video: User is host/co-host');
        return;
      }
      setIsVideoLockedByHost(payload?.locked !== false);
      setModerationNotice('The host has turned off your camera.');
      forceStopVideo();
    });

    socket.on('allow-camera', () => {
      setIsVideoLockedByHost(false);
      setModerationNotice('The host has allowed participants to turn on cameras.');
    });

    socket.on('force-disconnect', ({ message }) => {
      soundService.playMeetingEndedSound('force_disconnect_' + Date.now(), true);
      setModerationNotice(message || 'You were removed from the meeting by the host.');
      setRemovedFromMeeting(true);
      leaveMeeting();
    });

    socket.on('meeting-ended-by-host', () => {
      soundService.playMeetingEndedSound('meeting_ended_' + (activeMeetingIdRef.current || meetingId), true);
      setModerationNotice('The meeting has been ended for everyone by the host.');
      setMeetingEndedByHost(true);
      setTimeout(() => {
        leaveMeetingRef.current?.();
      }, 600);
    });

    socket.on('role-changed', ({ socketId, targetUserId, newRole }) => {
      if (socket.id === socketId) {
        setRole(newRole);
        roleRef.current = newRole;
      }
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const participant = next.get(socketId);
        if (participant) {
          next.set(socketId, {
            ...participant,
            user: { ...participant.user, role: newRole },
          });
        }
        return next;
      });
    });

    socket.on('meeting-lock-changed', ({ isLocked }) => {
      setIsMeetingLocked(isLocked);
    });

    socket.on('meeting-locked-error', ({ message }) => {
      setMeetingLockedError(message || 'This meeting is locked by the host.');
      setInWaitingRoom(false);
    });

    socket.on('screen-share-permission-changed', ({ allowed }) => {
      setScreenShareAllowed(allowed);
      if (!allowed && isScreenSharingRef.current && !isUserHostOrCoHost()) {
        stopScreenShare();
      }
    });

    socket.on('chat-permission-changed', ({ allowed, chatAllowed: ca }) => {
      const isAllowed = typeof ca === 'boolean' ? ca : Boolean(allowed);
      setChatAllowed(isAllowed);
    });

    socket.on('chat-error', ({ message }) => {
      setModerationNotice(message || 'Chat action failed');
    });

    socket.on('moderation-error', ({ message }) => {
      setModerationNotice(message);
    });

    // 13. Participant Left
    const handleParticipantLeft = ({ socketId, eventId, participantName, user }) => {
      if (!socketId || socket.id === socketId) return;

      const evtKey = eventId || `leave_${socketId}_${user?.userId || ''}`;
      if (isEventProcessed(evtKey)) return;

      const existing = remoteParticipantsRef.current.get(socketId);
      const pName = participantName || user?.name || existing?.user?.name || 'A participant';
      const evtId = eventId || `leave_${socketId}_${Date.now()}`;

      // Play meeting-ended sound for all participants when any participant leaves / cuts call
      soundService.playMeetingEndedSound(evtId, true);

      // Show activity notification toast
      addActivityToast({
        id: evtId,
        type: 'leave',
        message: `${pName} left the meeting`,
        timestamp: Date.now(),
      });

      if (peersRef.current.has(socketId)) {
        const pc = peersRef.current.get(socketId);
        try {
          pc.close();
        } catch (e) {}
        peersRef.current.delete(socketId);
      }
      candidateQueuesRef.current.delete(socketId);
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        next.delete(socketId);
        // Also clean up any socket that shared the same userId
        if (user?.userId) {
          for (const [sId, existingP] of prev.entries()) {
            if (existingP.user?.userId === user.userId) {
              next.delete(sId);
              if (peersRef.current.has(sId)) {
                try { peersRef.current.get(sId).close(); } catch (e) {}
                peersRef.current.delete(sId);
              }
            }
          }
        }
        return next;
      });
    };

    socket.on('user-left', handleParticipantLeft);
    socket.on('participant:left', handleParticipantLeft);

    // Network Quality updates from peers
    socket.on('network-quality-update', ({ socketId, quality }) => {
      setRemoteQualityMap((prev) => new Map(prev).set(socketId, quality));
    });

    // Waiting Room runtime changes
    socket.on('waiting-room-changed', ({ enabled }) => {
      setWaitingRoomEnabled(enabled);
    });

    // Host transfer
    socket.on('host-transferred', ({ newHostName, newHostSocketId }) => {
      addActivityToast({
        id: 'host_transfer_' + Date.now(),
        type: 'info',
        message: `${newHostName} is now the meeting host`,
        timestamp: Date.now(),
      });
      if (socket.id === newHostSocketId) {
        setRole('HOST');
      }
    });

    // Recording Broadcast
    socket.on('recording:started', ({ startedBy }) => {
      setIsMeetingRecorded(true);
      setRecordingStartedBy(startedBy);
      addActivityToast({
        id: 'rec_started',
        type: 'recording',
        message: `${startedBy} started recording this meeting`,
        timestamp: Date.now(),
      });
    });

    socket.on('recording:stopped', () => {
      setIsMeetingRecorded(false);
      setRecordingStartedBy(null);
      addActivityToast({
        id: 'rec_stopped',
        type: 'recording',
        message: 'Meeting recording has stopped',
        timestamp: Date.now(),
      });
    });

    // Live Captions Stream
    socket.on('caption:stream', (caption) => {
      setLiveCaptions((prev) => {
        const next = [...prev, caption];
        if (next.length > 5) next.shift();
        return next;
      });
    });

    // Live Room Transcripts Synchronization (Multi-Participant)
    socket.on('transcript:new', (segment) => {
      if (!segment || !segment.text) return;
      setRoomTranscripts((prev) => {
        if (prev.some((t) => t.id === segment.id)) return prev;
        const updated = [...prev, segment];
        return updated;
      });
    });

    socket.on('transcript:history', ({ transcripts: history }) => {
      if (Array.isArray(history) && history.length > 0) {
        setRoomTranscripts((prev) => {
          const existingIds = new Set(prev.map((t) => t.id));
          const merged = [...prev];
          history.forEach((h) => {
            if (h && h.id && !existingIds.has(h.id)) {
              existingIds.add(h.id);
              merged.push(h);
            }
          });
          merged.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
          return merged;
        });
      }
    });

    // Breakout Rooms Events
    socket.on('breakout:rooms-created', ({ rooms }) => {
      setBreakoutRooms(rooms || []);
    });

    socket.on('breakout:assignments-updated', ({ assignments }) => {
      setBreakoutAssignments(assignments || {});
    });

    socket.on('breakout:rooms-opened', (data) => {
      setBreakoutOpenStatus(true);
      setBreakoutRooms(data.rooms || []);
      setBreakoutAssignments(data.assignments || {});
      addActivityToast({
        id: 'breakout_opened',
        type: 'info',
        message: 'Breakout rooms are now open. You can join your assigned room.',
        timestamp: Date.now(),
      });
    });

    socket.on('breakout:joined-success', ({ breakoutId, roomName }) => {
      setActiveBreakoutId(breakoutId);
      setActiveBreakoutName(roomName);
    });

    socket.on('breakout:returned-to-main', () => {
      setActiveBreakoutId(null);
      setActiveBreakoutName('');
    });

    socket.on('breakout:rooms-closed', ({ message }) => {
      setBreakoutOpenStatus(false);
      setActiveBreakoutId(null);
      setActiveBreakoutName('');
      addActivityToast({
        id: 'breakout_closed',
        type: 'info',
        message: message || 'Breakout rooms have ended. Everyone is back in the main meeting.',
        timestamp: Date.now(),
      });
    });

    socket.on('breakout:announcement', ({ message, sender }) => {
      setBreakoutAnnouncement({ message, sender, timestamp: Date.now() });
      setTimeout(() => setBreakoutAnnouncement(null), 8000);
    });

    // Emit join-room with genuine authenticated Google token
    const authToken = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;
    socket.emit('join-room', {
      meetingId,
      token: authToken,
      user: {
        ...userProfile,
        token: authToken,
        audioEnabled: typeof userProfile?.audioEnabled === 'boolean' ? userProfile.audioEnabled : !isAudioMuted,
        videoEnabled: typeof userProfile?.videoEnabled === 'boolean' ? userProfile.videoEnabled : !isVideoMuted,
      },
    });
  }, [createPeerConnection, isAudioMuted, isVideoMuted, forceMuteAudio, forceStopVideo, stopScreenShare, isUserHostOrCoHost]);


  /**
   * Host / Co-Host Moderation Action Triggers
   */
  const admitParticipant = useCallback((targetSocketId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('admit-participant', {
        meetingId: activeMeetingId,
        targetSocketId,
      });
    }
  }, [activeMeetingId]);

  const rejectParticipant = useCallback((targetSocketId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('reject-participant', {
        meetingId: activeMeetingId,
        targetSocketId,
      });
    }
  }, [activeMeetingId]);

  const admitAll = useCallback(() => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('admit-all', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  const muteParticipant = useCallback((targetSocketId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('mute-participant', {
        meetingId: activeMeetingId,
        targetSocketId,
      });
    }
  }, [activeMeetingId]);

  const muteAll = useCallback(() => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('mute-all-participants', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  const allowUnmute = useCallback(() => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('allow-unmute', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  const stopParticipantVideo = useCallback((targetSocketId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('stop-participant-video', {
        meetingId: activeMeetingId,
        targetSocketId,
      });
    }
  }, [activeMeetingId]);

  const stopAllCameras = useCallback(() => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('stop-all-cameras', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  const allowCamera = useCallback(() => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('allow-camera', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  const removeParticipant = useCallback((targetSocketId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('remove-participant', {
        meetingId: activeMeetingId,
        targetSocketId,
      });
    }
  }, [activeMeetingId]);

  const assignCoHost = useCallback((targetSocketId, targetUserId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('assign-co-host', {
        meetingId: activeMeetingId,
        targetSocketId,
        targetUserId,
      });
    }
  }, [activeMeetingId]);

  const removeCoHost = useCallback((targetSocketId, targetUserId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('remove-co-host', {
        meetingId: activeMeetingId,
        targetSocketId,
        targetUserId,
      });
    }
  }, [activeMeetingId]);

  const lockMeeting = useCallback((isLocked) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('lock-meeting', {
        meetingId: activeMeetingId,
        isLocked,
      });
    }
  }, [activeMeetingId]);

  const toggleScreenSharePermission = useCallback((allowed) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('toggle-screen-share-permission', {
        meetingId: activeMeetingId,
        allowed,
      });
    }
  }, [activeMeetingId]);

  const endMeetingForAll = useCallback(() => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('end-meeting-for-all', {
        meetingId: activeMeetingId,
      });
    }
  }, [activeMeetingId]);

  const lowerParticipantHand = useCallback((targetSocketId) => {
    if (socketRef.current && activeMeetingId) {
      socketRef.current.emit('lower-participant-hand', {
        meetingId: activeMeetingId,
        targetSocketId,
      });
    }
  }, [activeMeetingId]);


  // System sleep / hibernation / tab freeze detector
  // When laptop wakes up from sleep after 1 hour, clock delta > 25s triggers session validation
  useEffect(() => {
    let lastTime = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const delta = now - lastTime;

      if (delta > 25000 && activeMeetingIdRef.current) {
        console.warn(`[WebRTC] System wake/resume detected (clock jump: ${Math.round(delta / 1000)}s). Validating session...`);
        const mid = activeMeetingIdRef.current;
        const sid = sessionIdRef.current;

        meetingService.validateSessionStatus(mid, sid)
          .then((res) => {
            if (!res.active || res.sessionExpired) {
              setSessionExpiredMessage(res.message || 'Your previous meeting session has ended.');
              leaveMeetingRef.current?.();
            }
          })
          .catch(() => {
            setSessionExpiredMessage('Your previous meeting session has ended.');
            leaveMeetingRef.current?.();
          });
      }
      lastTime = now;
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      leaveMeetingRef.current?.();
    };
  }, []);

  const rejoinMeetingRoom = useCallback(async () => {
    const targetRoomId = activeMeetingIdRef.current;
    const profile = currentUserRef.current;
    if (!targetRoomId || !profile) return;

    const freshSessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
    sessionIdRef.current = freshSessionId;
    setCurrentSessionId(freshSessionId);
    sessionStartTimeRef.current = null;
    setSessionStartTime(null);

    const token = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;
    const updatedProfile = {
      ...profile,
      sessionId: freshSessionId,
    };
    currentUserRef.current = updatedProfile;

    const socket = socketRef.current || connectSocket();
    socketRef.current = socket;
    setConnectionStatus('connecting');

    socket.emit('join-room', {
      meetingId: targetRoomId,
      user: updatedProfile,
      token,
    });
  }, []);

  return {
    localStream,
    screenStream,
    remoteParticipants,
    isAudioMuted,
    isVideoMuted,
    isScreenSharing,
    connectionStatus,
    sessionStartTime,
    currentSessionId,
    rejoinMeetingRoom,
    resetSessionTimer: () => {
      const now = Date.now();
      sessionStartTimeRef.current = now;
      setSessionStartTime(now);
    },
    permissionError,
    role,
    inWaitingRoom,
    waitingRoomMessage,
    waitingParticipants,
    isMeetingLocked,
    screenShareAllowed,
    chatMessages,
    floatingReactions,
    participantReactions,
    isHandRaised,
    localHandRaisedAt,
    meetingLockedError,
    handRaisedAlert,
    dismissHandRaisedAlert: () => setHandRaisedAlert(null),
    lowerAllHands,
    moderationNotice,
    clearModerationNotice: () => setModerationNotice(null),
    removedFromMeeting,
    meetingEndedByHost,
    sessionExpiredMessage,
    clearSessionExpiredMessage: () => setSessionExpiredMessage(null),
    startLocalMedia,
    stopLocalMedia,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    toggleRaiseHand,
    sendReaction,
    sendChatMessage,
    joinMeetingRoom,
    leaveMeeting,
    admitParticipant,
    rejectParticipant,
    admitAll,
    muteParticipant,
    muteAll,
    stopParticipantVideo,
    stopAllCameras,
    allowUnmute,
    allowCamera,
    isAudioLockedByHost,
    isVideoLockedByHost,
    removeParticipant,
    assignCoHost,
    removeCoHost,
    lockMeeting,
    toggleScreenSharePermission,
    chatAllowed,
    toggleChatPermission,
    endMeetingForAll,
    lowerParticipantHand,
    activityToasts,
    dismissActivityToast,
    addActivityToast,
    // Phase 2: Host controls
    waitingRoomEnabled,
    toggleWaitingRoom: (enabled) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('toggle-waiting-room', { meetingId: activeMeetingId, enabled });
      }
    },
    transferHost: (targetSocketId, targetUserId) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('transfer-host', { meetingId: activeMeetingId, targetSocketId, targetUserId });
      }
    },
    // Phase 3: Network Quality
    networkQuality,
    remoteQualityMap,
    // Phase 5: Recording Broadcast
    isMeetingRecorded,
    recordingStartedBy,
    startMeetingRecordingBroadcast: (name) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('recording:start', { meetingId: activeMeetingId });
      }
    },
    stopMeetingRecordingBroadcast: () => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('recording:stop', { meetingId: activeMeetingId });
      }
    },
    // Phase 6: Live Captions & Multi-Participant Transcripts
    liveCaptions,
    roomTranscripts,
    sendLiveCaption: (text, language, isFinal = true) => {
      const mid = activeMeetingIdRef.current || activeMeetingId;
      if (socketRef.current && mid && text?.trim()) {
        socketRef.current.emit('caption:send', {
          meetingId: mid,
          text: text.trim(),
          language: language || 'hi-IN',
          speakerName: currentUserRef.current?.name || 'Participant',
          isFinal: Boolean(isFinal),
        });
      }
    },
    sendTranscript: (transcript) => {
      const mid = activeMeetingIdRef.current || activeMeetingId;
      if (socketRef.current && mid && transcript?.text?.trim()) {
        socketRef.current.emit('transcript:send', {
          meetingId: mid,
          transcript,
        });
      }
    },
    sendAudioChunk: (chunkData, ackCallback) => {
      const mid = activeMeetingIdRef.current || activeMeetingId;
      if (socketRef.current && mid && chunkData?.audioBase64) {
        socketRef.current.emit(
          'transcript:audio-chunk',
          { meetingId: mid, ...chunkData },
          ackCallback
        );
      }
    },
    requestTranscriptHistory: () => {
      const mid = activeMeetingIdRef.current || activeMeetingId;
      if (socketRef.current && mid) {
        socketRef.current.emit('transcript:get-history', { meetingId: mid });
      }
    },
    // Phase 8: Breakout Rooms
    breakoutRooms,
    activeBreakoutId,
    activeBreakoutName,
    breakoutAssignments,
    breakoutAnnouncement,
    breakoutOpenStatus,
    createBreakoutRooms: (rooms) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:create-rooms', { meetingId: activeMeetingId, rooms });
      }
    },
    assignBreakoutParticipants: (assignments) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:assign-participants', { meetingId: activeMeetingId, assignments });
      }
    },
    openAllBreakoutRooms: (durationMinutes) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:open-all', { meetingId: activeMeetingId, durationMinutes });
      }
    },
    joinBreakoutRoom: (breakoutId) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:join-room', { meetingId: activeMeetingId, breakoutId });
      }
    },
    leaveBreakoutRoom: () => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:leave-room', { meetingId: activeMeetingId, breakoutId: activeBreakoutId });
      }
    },
    closeAllBreakoutRooms: () => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:close-all', { meetingId: activeMeetingId });
      }
    },
    broadcastBreakoutAnnouncement: (message) => {
      if (socketRef.current && activeMeetingId) {
        socketRef.current.emit('breakout:broadcast-message', { meetingId: activeMeetingId, message });
      }
    },
    // Visual Effects & Virtual Backgrounds
    activeEffect,
    applyVideoEffect,
    socket: socketRef.current,
    socketRef,
    localSocketId: socketRef.current?.id,
  };
};

export default useWebRTC;
