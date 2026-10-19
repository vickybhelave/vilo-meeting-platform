import { useState, useRef, useEffect, useCallback } from 'react';
import { getSocket, connectSocket } from '../services/socket.js';
import { rtcConfiguration } from '../utils/webrtcConfig.js';

export const useWebRTC = () => {
  const [localStream, setLocalStream] = useState(null);
  const [remoteParticipants, setRemoteParticipants] = useState(new Map());
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // 'connecting' | 'connected' | 'reconnecting' | 'failed'
  const [permissionError, setPermissionError] = useState(null);
  const [activeMeetingId, setActiveMeetingId] = useState(null);

  // Advanced Roles, Waiting Room & Meeting Controls state
  const [role, setRole] = useState('attendee'); // 'host' | 'co-host' | 'attendee'
  const [inWaitingRoom, setInWaitingRoom] = useState(false);
  const [waitingRoomMessage, setWaitingRoomMessage] = useState('');
  const [waitingParticipants, setWaitingParticipants] = useState([]);
  const [isMeetingLocked, setIsMeetingLocked] = useState(false);
  const [screenShareAllowed, setScreenShareAllowed] = useState(true);
  const [chatMessages, setChatMessages] = useState([]);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [isHandRaised, setIsHandRaised] = useState(false);

  // References to preserve state across renders
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // socketId => RTCPeerConnection
  const socketRef = useRef(null);
  const candidateQueuesRef = useRef(new Map()); // socketId => candidate[]
  const currentUserRef = useRef(null);
  const isScreenSharingRef = useRef(false);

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

      const stream = await navigator.mediaDevices.getUserMedia({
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

      localStreamRef.current = stream;
      setLocalStream(stream);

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
      throw new Error(errMsg);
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
    }
  }, []);

  /**
   * Toggle local microphone (mute/unmute)
   */
  const toggleAudio = useCallback(() => {
    if (!localStreamRef.current) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      const newMuted = !audioTrack.enabled;
      setIsAudioMuted(newMuted);

      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('toggle-audio', {
          meetingId: activeMeetingId,
          audioEnabled: !newMuted,
        });
      }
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
          meetingId: activeMeetingId,
          audioEnabled: false,
        });
      }
    }
  }, [activeMeetingId]);

  /**
   * Toggle local camera (on/off)
   */
  const toggleVideo = useCallback(() => {
    if (!localStreamRef.current) return;
    const videoTrack = localStreamRef.current.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      const newMuted = !videoTrack.enabled;
      setIsVideoMuted(newMuted);

      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('toggle-video', {
          meetingId: activeMeetingId,
          videoEnabled: !newMuted,
        });
      }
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
      const [remoteStream] = event.streams;
      if (remoteStream) {
        setRemoteParticipants((prev) => {
          const next = new Map(prev);
          const existing = next.get(remoteSocketId) || {
            socketId: remoteSocketId,
            user: remoteUser || {},
            audioEnabled: true,
            videoEnabled: true,
            isScreenSharing: false,
          };

          next.set(remoteSocketId, {
            ...existing,
            stream: remoteStream,
            user: remoteUser || existing.user,
          });
          return next;
        });
      }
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
    setIsHandRaised(nextState);
    if (socketRef.current) {
      socketRef.current.emit('raise-hand', {
        meetingId: activeMeetingId,
        isHandRaised: nextState,
      });
    }
  }, [isHandRaised, activeMeetingId]);

  /**
   * Send floating reaction
   */
  const sendReaction = useCallback((reaction) => {
    if (socketRef.current) {
      socketRef.current.emit('send-reaction', {
        meetingId: activeMeetingId,
        reaction,
      });
    }
  }, [activeMeetingId]);

  /**
   * Send Chat message (public or private)
   */
  const sendChatMessage = useCallback(({ text, isPrivate = false, recipientSocketId = null, recipientUserId = null, recipientName = null }) => {
    if (!socketRef.current || !text?.trim()) return;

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
  }, [activeMeetingId]);

  /**
   * Join live meeting session: connects socket and hooks up WebRTC signaling
   */
  const joinMeetingRoom = useCallback(async (meetingId, userProfile) => {
    setActiveMeetingId(meetingId);
    currentUserRef.current = userProfile;

    const socket = connectSocket();
    socketRef.current = socket;
    setConnectionStatus('connecting');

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
    socket.on('admitted-to-meeting', async ({ role: authoritativeRole, isLocked, screenShareAllowed: ssAllowed, participants }) => {
      setInWaitingRoom(false);
      setWaitingRoomMessage('');
      setRole(authoritativeRole || 'attendee');
      setIsMeetingLocked(Boolean(isLocked));
      setScreenShareAllowed(ssAllowed !== false);
      setConnectionStatus('connected');

      // Request chat history
      socket.emit('get-chat-history', { meetingId });

      // Connect with existing participants
      for (const p of participants || []) {
        const { socketId, user } = p;

        setRemoteParticipants((prev) => {
          const next = new Map(prev);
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
    socket.on('user-joined', ({ socketId, user }) => {
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        next.set(socketId, {
          socketId,
          user,
          audioEnabled: user?.audioEnabled !== false,
          videoEnabled: user?.videoEnabled !== false,
          isScreenSharing: false,
        });
        return next;
      });
    });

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
    socket.on('user-raise-hand', ({ socketId, isHandRaised: raised, loweredByHost }) => {
      if (socket.id === socketId && loweredByHost) {
        setIsHandRaised(false);
      }
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        const participant = next.get(socketId);
        if (participant) {
          next.set(socketId, {
            ...participant,
            user: { ...participant.user, isHandRaised: raised },
          });
        }
        return next;
      });
    });

    // 10. Reactions
    socket.on('receive-reaction', ({ reaction, userName, id }) => {
      setFloatingReactions((prev) => [...prev, { id, reaction, userName }]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
      }, 3500);
    });

    // 11. Chat messages & history
    socket.on('receive-chat-message', (msg) => {
      setChatMessages((prev) => [...prev, msg]);
    });

    socket.on('chat-history', ({ messages: history }) => {
      setChatMessages(history || []);
    });

    // 12. Moderation Controls from Host
    socket.on('force-mute', () => {
      forceMuteAudio();
    });

    socket.on('force-disconnect', ({ message }) => {
      alert(message || 'You were removed from the meeting by the host.');
      leaveMeeting();
      window.location.href = '/dashboard';
    });

    socket.on('meeting-ended-by-host', () => {
      alert('The meeting has been ended for everyone by the host.');
      leaveMeeting();
      window.location.href = '/dashboard';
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

    socket.on('screen-share-permission-changed', ({ allowed }) => {
      setScreenShareAllowed(allowed);
      if (!allowed && isScreenSharingRef.current && role !== 'host' && role !== 'co-host') {
        stopScreenShare();
      }
    });

    socket.on('moderation-error', ({ message }) => {
      alert(message);
    });

    // 13. Participant Left
    socket.on('user-left', ({ socketId }) => {
      if (peersRef.current.has(socketId)) {
        const pc = peersRef.current.get(socketId);
        pc.close();
        peersRef.current.delete(socketId);
      }
      candidateQueuesRef.current.delete(socketId);
      setRemoteParticipants((prev) => {
        const next = new Map(prev);
        next.delete(socketId);
        return next;
      });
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
   * Leave Meeting and clean up all connections and media
   */
  const leaveMeeting = useCallback(() => {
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

  useEffect(() => {
    return () => {
      leaveMeeting();
    };
  }, [leaveMeeting]);

  return {
    localStream,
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
    isHandRaised,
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
    endMeetingForAll,
    lowerParticipantHand,
    socket: socketRef.current,
  };
};

export default useWebRTC;
