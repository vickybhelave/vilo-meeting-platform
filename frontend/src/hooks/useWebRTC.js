import { useState, useRef, useEffect, useCallback } from 'react';
import { getSocket, connectSocket } from '../services/socket.js';
import { meetingService } from '../services/meetingService.js';
import { rtcConfiguration } from '../utils/webrtcConfig.js';
import soundService from '../services/soundService.js';

export const useWebRTC = () => {
  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [remoteParticipants, setRemoteParticipants] = useState(new Map());
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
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
  const heartbeatTimerRef = useRef(null);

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
        stream = await navigator.mediaDevices.getUserMedia({
          video: video
            ? {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user',
              }
            : false,
          audio: audio
            ? {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : false,
        });
      } catch (initialErr) {
        console.warn('[WebRTC] Full media access failed, trying audio/video fallback:', initialErr.message);
        // Fallback: try audio only if video failed
        if (video && audio) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: false,
            });
            setIsVideoMuted(true);
          } catch (audioErr) {
            // Try video only
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
                audio: false,
              });
              setIsAudioMuted(true);
            } catch (bothErr) {
              stream = new MediaStream();
              setIsAudioMuted(true);
              setIsVideoMuted(true);
            }
          }
        } else {
          stream = new MediaStream();
          setIsAudioMuted(true);
          setIsVideoMuted(true);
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
   * Toggle local microphone (mute/unmute) with hardware track acquisition if missing
   */
  const toggleAudio = useCallback(async () => {
    try {
      let stream = localStreamRef.current;
      let audioTrack = stream ? stream.getAudioTracks()[0] : null;

      if (!audioTrack || audioTrack.readyState === 'ended') {
        // Microphone track not acquired yet - prompt user and attach track
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        const newTrack = newStream.getAudioTracks()[0];
        if (!newTrack) return;

        if (!stream) {
          stream = new MediaStream([newTrack]);
          localStreamRef.current = stream;
        } else {
          if (audioTrack) stream.removeTrack(audioTrack);
          stream.addTrack(newTrack);
        }

        audioTrack = newTrack;

        peersRef.current.forEach((pc) => {
          const senders = pc.getSenders();
          const audioSender = senders.find((s) => s.track && s.track.kind === 'audio');
          if (audioSender) {
            audioSender.replaceTrack(newTrack);
          } else {
            pc.addTrack(newTrack, stream);
          }
        });

        const updatedStream = new MediaStream(stream.getTracks());
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);
        setIsAudioMuted(false);

        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('toggle-audio', {
            meetingId: activeMeetingIdRef.current || activeMeetingId,
            audioEnabled: true,
          });
        }
        return;
      }

      const newEnabled = !audioTrack.enabled;
      audioTrack.enabled = newEnabled;
      setIsAudioMuted(!newEnabled);

      const updatedStream = new MediaStream(stream.getTracks());
      localStreamRef.current = updatedStream;
      setLocalStream(updatedStream);

      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('toggle-audio', {
          meetingId: activeMeetingIdRef.current || activeMeetingId,
          audioEnabled: newEnabled,
        });
      }
    } catch (err) {
      console.error('[WebRTC] toggleAudio error:', err);
    }
  }, [activeMeetingId]);

  /**
   * Force Mute local microphone (invoked when host mutes this participant)
   */
  const forceMuteAudio = useCallback(() => {
    if (!localStreamRef.current) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (audioTrack && audioTrack.enabled) {
      audioTrack.enabled = false;
      setIsAudioMuted(true);
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('toggle-audio', {
          meetingId: activeMeetingIdRef.current || activeMeetingId,
          audioEnabled: false,
        });
      }
    }
  }, [activeMeetingId]);

  /**
   * Toggle local camera (on/off) with hardware track acquisition if missing
   */
  const toggleVideo = useCallback(async () => {
    try {
      let stream = localStreamRef.current;
      let videoTrack = stream ? stream.getVideoTracks()[0] : null;

      if (!videoTrack || videoTrack.readyState === 'ended') {
        // Camera track not acquired yet - prompt user and attach track
        const newStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        });
        const newTrack = newStream.getVideoTracks()[0];
        if (!newTrack) return;

        if (!stream) {
          stream = new MediaStream([newTrack]);
          localStreamRef.current = stream;
        } else {
          if (videoTrack) stream.removeTrack(videoTrack);
          stream.addTrack(newTrack);
        }

        videoTrack = newTrack;

        peersRef.current.forEach((pc) => {
          const senders = pc.getSenders();
          const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
          if (videoSender) {
            videoSender.replaceTrack(newTrack);
          } else {
            pc.addTrack(newTrack, stream);
          }
        });

        const updatedStream = new MediaStream(stream.getTracks());
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);
        setIsVideoMuted(false);

        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('toggle-video', {
            meetingId: activeMeetingIdRef.current || activeMeetingId,
            videoEnabled: true,
          });
        }
        return;
      }

      const newEnabled = !videoTrack.enabled;
      videoTrack.enabled = newEnabled;
      setIsVideoMuted(!newEnabled);

      const updatedStream = new MediaStream(stream.getTracks());
      localStreamRef.current = updatedStream;
      setLocalStream(updatedStream);

      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('toggle-video', {
          meetingId: activeMeetingIdRef.current || activeMeetingId,
          videoEnabled: newEnabled,
        });
      }
    } catch (err) {
      console.error('[WebRTC] toggleVideo error:', err);
    }
  }, [activeMeetingId]);

  /**
   * Helper: Create Peer Connection for a specific remote socket
   */
  const createPeerConnection = useCallback((remoteSocketId, remoteUser) => {
    if (peersRef.current.has(remoteSocketId)) {
      return peersRef.current.get(remoteSocketId);
    }

    const pc = new RTCPeerConnection(rtcConfiguration);
    peersRef.current.set(remoteSocketId, pc);

    // Add local media tracks to peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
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
      let remoteStream = event.streams && event.streams[0];
      if (!remoteStream) {
        remoteStream = new MediaStream([event.track]);
      }

      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const existing = next.get(remoteSocketId) || {
          socketId: remoteSocketId,
          user: remoteUser || {},
          audioEnabled: true,
          videoEnabled: true,
          isScreenSharing: false,
        };

        if (existing.stream && existing.stream !== remoteStream) {
          if (!existing.stream.getTracks().some((t) => t.id === event.track.id)) {
            existing.stream.addTrack(event.track);
          }
          remoteStream = existing.stream;
        }

        next.set(remoteSocketId, {
          ...existing,
          stream: remoteStream,
          user: remoteUser || existing.user,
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
      if (!screenShareAllowed && role !== 'host' && role !== 'co-host') {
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

    // Revert video sender track back to camera track
    const cameraVideoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (cameraVideoTrack) {
      peersRef.current.forEach((pc) => {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          videoSender.replaceTrack(cameraVideoTrack);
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
   * Send floating reaction (supports single emoji reaction and double-tap burst)
   */
  const sendReaction = useCallback((reaction, isBurst = false, burstCount = 12) => {
    if (socketRef.current) {
      socketRef.current.emit('send-reaction', {
        meetingId: activeMeetingId,
        reaction,
        emoji: reaction,
        isBurst: Boolean(isBurst),
        burstCount: isBurst ? burstCount : 1,
      });
    }
  }, [activeMeetingId]);

  /**
   * Send Chat message (public or private)
   */
  const sendChatMessage = useCallback(({ text, isPrivate = false, recipientSocketId = null, recipientUserId = null, recipientName = null }) => {
    if (!socketRef.current || !text?.trim()) return;

    // Client-side permission guard: non-host cannot send when chat is disabled
    const isHost = role === 'HOST' || role === 'host';
    if (!chatAllowed && !isHost) {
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
    activeMeetingIdRef.current = meetingId;
    setActiveMeetingId(meetingId);
    currentUserRef.current = userProfile;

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
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
    });

    // 1. Waiting room notification
    socket.on('waiting-room-status', ({ inWaitingRoom: waiting, message }) => {
      setInWaitingRoom(Boolean(waiting));
      setWaitingRoomMessage(message || 'Please wait, the host will admit you shortly.');
      setConnectionStatus('connecting');
    });

    // 2. Waiting list update for Host & Co-Hosts
    socket.on('waiting-list-update', ({ waitingParticipants: list }) => {
      setWaitingParticipants(list || []);
    });

    // 3. Admitted to Meeting (from waiting room or direct join)
    socket.on('admitted-to-meeting', async ({ role: authoritativeRole, isLocked, screenShareAllowed: ssAllowed, chatAllowed: chatPerm, participants, sessionId, heartbeatIntervalMs }) => {
      setInWaitingRoom(false);
      setWaitingRoomMessage('');
      setRole(authoritativeRole || 'attendee');
      setIsMeetingLocked(Boolean(isLocked));
      setScreenShareAllowed(ssAllowed !== false);
      setChatAllowed(chatPerm !== false);
      setConnectionStatus('connected');
      setSessionExpiredMessage(null);

      // Play meeting start sound
      const startEvtId = `start_${activeMeetingIdRef.current || meetingId}_${sessionId || 'init'}`;
      soundService.playMeetingStartSound(startEvtId);

      if (sessionId) {
        sessionIdRef.current = sessionId;
      }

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

      // Connect with existing participants (strictly excluding self and stale duplicates)
      const myUserId = currentUserRef.current?.userId;
      for (const p of participants || []) {
        const { socketId, user } = p;
        if (!socketId || socketId === socket.id) continue;
        if (myUserId && user?.userId === myUserId) continue;

        setRemoteParticipants((prev) => {
          const next = new Map(prev);
          // Clean up any stale participant entry with the SAME userId under an older socket
          if (user?.userId) {
            for (const [sId, existingP] of prev.entries()) {
              if (existingP.user?.userId === user.userId && sId !== socketId) {
                next.delete(sId);
                if (peersRef.current.has(sId)) {
                  try { peersRef.current.get(sId).close(); } catch (e) {}
                  peersRef.current.delete(sId);
                }
              }
            }
          }
          next.set(socketId, {
            socketId,
            user,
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
      const myUserId = currentUserRef.current?.userId;
      if (myUserId && user?.userId === myUserId) return;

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
        // Clean up any stale participant entry with the SAME userId under an older socket
        if (user?.userId) {
          for (const [sId, existingP] of prev.entries()) {
            if (existingP.user?.userId === user.userId && sId !== socketId) {
              next.delete(sId);
              if (peersRef.current.has(sId)) {
                try { peersRef.current.get(sId).close(); } catch (e) {}
                peersRef.current.delete(sId);
              }
            }
          }
        }
        next.set(socketId, {
          socketId,
          user,
          audioEnabled: user?.audioEnabled !== false,
          videoEnabled: user?.videoEnabled !== false,
          isScreenSharing: false,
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

        if (candidateQueuesRef.current.has(from)) {
          const queue = candidateQueuesRef.current.get(from);
          for (const cand of queue) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
          candidateQueuesRef.current.delete(from);
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc-answer', {
          to: from,
          answer,
        });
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
          next.set(socketId, { ...participant, videoEnabled });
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

    socket.on('force-mute', () => {
      forceMuteAudio();
    });

    socket.on('force-disconnect', ({ message }) => {
      setModerationNotice(message || 'You were removed from the meeting by the host.');
      setRemovedFromMeeting(true);
      leaveMeeting();
    });

    socket.on('meeting-ended-by-host', () => {
      soundService.playMeetingEndedSound('meeting_ended_' + (activeMeetingIdRef.current || meetingId));
      setModerationNotice('The meeting has been ended for everyone by the host.');
      setMeetingEndedByHost(true);
      setTimeout(() => {
        leaveMeetingRef.current?.();
      }, 600);
    });

    socket.on('role-changed', ({ socketId, targetUserId, newRole }) => {
      if (socket.id === socketId) {
        setRole(newRole);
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
      if (!allowed && isScreenSharingRef.current && role !== 'HOST' && role !== 'CO_HOST' && role !== 'host' && role !== 'co-host') {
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

      // Departure does not play participant joined sound (silent)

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

    // Emit join-room
    socket.emit('join-room', {
      meetingId,
      user: {
        ...userProfile,
        audioEnabled: !isAudioMuted,
        videoEnabled: !isVideoMuted,
      },
    });
  }, [createPeerConnection, isAudioMuted, isVideoMuted, forceMuteAudio, stopScreenShare]);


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

  return {
    localStream,
    screenStream,
    remoteParticipants,
    isAudioMuted,
    isVideoMuted,
    isScreenSharing,
    connectionStatus,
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
    // Phase 6: Live Captions
    liveCaptions,
    sendLiveCaption: (text, language, isFinal = true) => {
      if (socketRef.current && activeMeetingId && text?.trim()) {
        socketRef.current.emit('caption:send', {
          meetingId: activeMeetingId,
          text: text.trim(),
          language: language || 'en-US',
          speakerName: currentUserRef.current?.name || 'Participant',
          isFinal: Boolean(isFinal),
        });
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
    socket: socketRef.current,
    socketRef,
    localSocketId: socketRef.current?.id,
  };
};

export default useWebRTC;
