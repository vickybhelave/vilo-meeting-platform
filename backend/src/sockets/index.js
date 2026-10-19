import { logger } from '../utils/logger.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import ChatMessage, { inMemoryChatMessages } from '../models/ChatMessage.js';
import { getDbStatus } from '../config/db.js';
import { createNotification, setNotificationSocketIO } from '../services/notificationService.js';
import {
  getMeetingByIdOrCode,
  setLiveMeetingChecker,
  recordParticipantConnected,
  recordParticipantDisconnected,
  updateParticipantHeartbeat,
  autoCloseMeetingIfEmpty,
} from '../services/meetingService.js';

// Heartbeat configuration
export const HEARTBEAT_INTERVAL_MS = 10000; // 10 seconds between client heartbeats
export const HEARTBEAT_TIMEOUT_MS = 35000;   // 35 seconds max silence before marking disconnected

// In-memory active meeting room tracking
// Map: canonicalMeetingId => {
//   participants: Map(socketId => { socketId, user, role, audioEnabled, videoEnabled, isScreenSharing, isHandRaised, lastHeartbeatAt, sessionId, status }),
//   waitingParticipants: Map(socketId => { socketId, user, requestedAt }),
//   coHosts: Set(userId),
//   isLocked: boolean,
//   screenShareAllowed: boolean
// }
const activeMeetingRooms = new Map();

/**
 * Helper to fetch meeting configuration from database or memory
 */
const getMeetingConfig = async (meetingId) => {
  return await getMeetingByIdOrCode(meetingId);
};

/**
 * Resolves any meeting code or ID into a single canonical ID
 */
export const resolveCanonicalMeeting = async (meetingIdOrCode) => {
  if (!meetingIdOrCode) return { canonicalId: null, meeting: null };
  const meeting = await getMeetingConfig(meetingIdOrCode);
  if (meeting) {
    const canonicalId = meeting.meetingId || meeting.meetingCode || String(meeting._id);
    return { canonicalId, meeting };
  }
  const raw = String(meetingIdOrCode).trim();
  const normalized = raw.toLowerCase().replace(/[\s-]/g, '');
  return { canonicalId: normalized || raw, meeting: null };
};

/**
 * Calculates current active, non-disconnected participant count for a meeting,
 * strictly deduplicated by userId/sessionId to prevent duplicate counts on reconnect.
 */
export const getLiveActiveCount = (canonicalId) => {
  if (!canonicalId) return 0;
  let roomState = activeMeetingRooms.get(canonicalId);
  if (!roomState) {
    const raw = String(canonicalId).trim();
    roomState = activeMeetingRooms.get(raw);
  }
  if (!roomState) {
    const normalized = String(canonicalId).trim().toLowerCase().replace(/[\s-]/g, '');
    roomState = activeMeetingRooms.get(normalized);
  }
  if (!roomState || !roomState.participants) return 0;

  const uniqueUsers = new Set();
  roomState.participants.forEach((p, socketId) => {
    if (p.status !== 'disconnected') {
      const identifier = p.userId || p.sessionId || socketId;
      uniqueUsers.add(identifier);
    }
  });
  return uniqueUsers.size;
};

export const ROLES = {
  HOST: 'HOST',
  CO_HOST: 'CO_HOST',
  PARTICIPANT: 'PARTICIPANT',
};

export const isHostRole = (r) => r === 'HOST' || r === 'host';
export const isCoHostRole = (r) => r === 'CO_HOST' || r === 'co-host';
export const canModerate = (r) => isHostRole(r) || isCoHostRole(r);

/**
 * Helper to determine user role authoritatively
 */
const getUserRole = (userId, meeting, roomState) => {
  if (!userId || !meeting) return ROLES.PARTICIPANT;
  if (userId === meeting.hostId || userId === meeting.host?.userId) {
    return ROLES.HOST;
  }
  if (
    meeting.coHosts?.includes(userId) ||
    (roomState && roomState.coHosts.has(userId))
  ) {
    return ROLES.CO_HOST;
  }
  return ROLES.PARTICIPANT;
};

/**
 * Helper to persist chat message in MongoDB and memory
 */
const saveChatMessage = async (chatData) => {
  const { connected } = getDbStatus();
  const msgObj = {
    ...chatData,
    createdAt: new Date(),
  };

  if (connected) {
    try {
      const saved = await ChatMessage.create(msgObj);
      return saved.toObject();
    } catch (err) {
      logger.error('Failed to save chat message in MongoDB:', err.message);
    }
  }

  const memMsg = {
    _id: 'chat_' + Date.now() + Math.random().toString(36).substring(2, 6),
    ...msgObj,
  };
  inMemoryChatMessages.push(memMsg);
  return memMsg;
};

export const initializeSockets = (io) => {
  if (!io) {
    logger.warn('Socket.IO instance not provided.');
    return;
  }

  setNotificationSocketIO(io);
  logger.info('Initializing Advanced WebRTC & Real-Time Meeting Sockets with Heartbeat Presence...');

  // Helper to broadcast live participant count to both pre-join subscribers and live meeting attendees
  const broadcastMeetingPresence = (canonicalId) => {
    if (!canonicalId) return;
    const count = getLiveActiveCount(canonicalId);
    const payload = {
      meetingId: canonicalId,
      canonicalId,
      count,
      activeParticipantsCount: count,
    };
    io.in(`meeting_presence_${canonicalId}`).emit('meeting-presence-update', payload);
    io.in(`meeting_presence_${canonicalId}`).emit('participant-count-update', payload);
    io.in(`meeting_${canonicalId}`).emit('meeting-presence-update', payload);
    io.in(`meeting_${canonicalId}`).emit('participant-count-update', payload);
  };

  // Provide live presence checker to meetingService to prevent stale meetings from showing ongoing
  setLiveMeetingChecker({
    getLiveCount: (canonicalId) => getLiveActiveCount(canonicalId),
    isUserLive: (canonicalId, userId, sessionId) => {
      const room = activeMeetingRooms.get(canonicalId);
      if (!room) return false;
      for (const p of room.participants.values()) {
        if (p.status !== 'disconnected' && ((sessionId && p.sessionId === sessionId) || (userId && p.userId === userId))) {
          return true;
        }
      }
      return false;
    },
  });

  // Background sweeper to detect disconnected participants (laptop sleep, shutdown, network loss)
  setInterval(() => {
    const now = Date.now();
    for (const [canonicalId, roomState] of activeMeetingRooms.entries()) {
      const timedOutSockets = [];

      for (const [sId, p] of roomState.participants.entries()) {
        const silenceMs = now - (p.lastHeartbeatAt || 0);
        if (silenceMs > HEARTBEAT_TIMEOUT_MS) {
          timedOutSockets.push({ socketId: sId, participant: p, silenceMs });
        }
      }

      for (const { socketId, participant, silenceMs } of timedOutSockets) {
        logger.warn(
          `[Presence] Participant ${participant.name} (${socketId}) timed out (${Math.round(silenceMs / 1000)}s without heartbeat). Expiring session.`
        );

        roomState.participants.delete(socketId);

        // Notify other room participants
        io.in(`meeting_${canonicalId}`).emit('user-left', {
          socketId,
          reason: 'heartbeat_timeout',
          userId: participant.userId,
        });

        // Notify and disconnect the timed out socket if still connected
        const clientSocket = io.sockets.sockets.get(socketId);
        if (clientSocket) {
          clientSocket.emit('session-expired', {
            reason: 'heartbeat_timeout',
            message: 'Your meeting session has expired due to inactivity or disconnection.',
          });
          clientSocket.leave(`meeting_${canonicalId}`);
          clientSocket.disconnect(true);
        }

        // Update database with disconnected status and left timestamp
        recordParticipantDisconnected(canonicalId, participant, 'disconnected').catch((err) => {
          logger.warn('[Presence] Error recording timeout disconnect in DB:', err.message);
        });
      }

      if (timedOutSockets.length > 0) {
        broadcastMeetingPresence(canonicalId);
      }

      // If room is now empty, automatically close and finalize meeting
      if (roomState.participants.size === 0 && roomState.waitingParticipants.size === 0) {
        logger.info(`[Presence] Meeting room ${canonicalId} is empty. Auto-closing meeting session.`);
        activeMeetingRooms.delete(canonicalId);
        broadcastMeetingPresence(canonicalId);
        autoCloseMeetingIfEmpty(canonicalId).catch((err) => {
          logger.warn('[Presence] Error auto-closing empty room in DB:', err.message);
        });
      }
    }
  }, 10000);

  io.on('connection', (socket) => {
    logger.info(`Socket client connected: ${socket.id}`);

    let currentMeetingId = null;
    let currentUserData = null;

    // Register user for real-time notification push
    socket.on('register-user', ({ userId, email }) => {
      if (userId) socket.join(`user_${userId}`);
      if (email) socket.join(`email_${email.toLowerCase()}`);
    });

    // Real-time meeting participant count subscription for Pre-Join screen
    socket.on('subscribe-meeting-presence', async ({ meetingId }) => {
      if (!meetingId) return;
      const { canonicalId } = await resolveCanonicalMeeting(meetingId);
      const targetId = canonicalId || meetingId;
      socket.join(`meeting_presence_${targetId}`);
      if (meetingId !== targetId) {
        socket.join(`meeting_presence_${meetingId}`);
      }

      const count = getLiveActiveCount(targetId);
      const payload = {
        meetingId: targetId,
        canonicalId: targetId,
        count,
        activeParticipantsCount: count,
      };
      socket.emit('meeting-presence-update', payload);
      socket.emit('participant-count-update', payload);
    });

    socket.on('unsubscribe-meeting-presence', async ({ meetingId }) => {
      if (!meetingId) return;
      const { canonicalId } = await resolveCanonicalMeeting(meetingId);
      const targetId = canonicalId || meetingId;
      socket.leave(`meeting_presence_${targetId}`);
      if (meetingId !== targetId) {
        socket.leave(`meeting_presence_${meetingId}`);
      }
    });

    socket.on('get-participant-count', async ({ meetingId }, callback) => {
      if (!meetingId) {
        if (typeof callback === 'function') callback({ count: 0, activeParticipantsCount: 0 });
        return;
      }
      const { canonicalId } = await resolveCanonicalMeeting(meetingId);
      const targetId = canonicalId || meetingId;
      const count = getLiveActiveCount(targetId);
      const payload = {
        meetingId: targetId,
        canonicalId: targetId,
        count,
        activeParticipantsCount: count,
      };
      if (typeof callback === 'function') {
        callback(payload);
      } else {
        socket.emit('meeting-presence-update', payload);
        socket.emit('participant-count-update', payload);
      }
    });

    /**
     * Get or initialize active room state
     */
    const getOrCreateRoomState = async (canonicalId, existingMeeting = null) => {
      if (!activeMeetingRooms.has(canonicalId)) {
        const meeting = existingMeeting || (await getMeetingConfig(canonicalId));
        const coHostsSet = new Set(meeting?.coHosts || []);

        activeMeetingRooms.set(canonicalId, {
          participants: new Map(),
          waitingParticipants: new Map(),
          coHosts: coHostsSet,
          isLocked: Boolean(meeting?.isLocked),
          screenShareAllowed: meeting?.settings?.participantScreenShare !== false,
          waitingRoomEnabled: Boolean(meeting?.settings?.waitingRoom),
        });
      }
      return activeMeetingRooms.get(canonicalId);
    };

    /**
     * Helper to broadcast waiting list to hosts and co-hosts
     */
    const broadcastWaitingList = (canonicalId) => {
      const roomState = activeMeetingRooms.get(canonicalId);
      if (!roomState) return;

      const waitingList = Array.from(roomState.waitingParticipants.values());

      roomState.participants.forEach((p, sId) => {
        if (canModerate(p.role)) {
          io.to(sId).emit('waiting-list-update', { waitingParticipants: waitingList });
        }
      });
    };

    /**
     * 1. JOIN ROOM / PRE-JOIN REQUEST
     */
    socket.on('join-room', async ({ meetingId, user }) => {
      if (!meetingId) return;

      const { canonicalId, meeting } = await resolveCanonicalMeeting(meetingId);
      currentMeetingId = canonicalId;

      if (meeting && meeting.status === 'cancelled') {
        socket.emit('meeting-error', { message: 'This meeting was cancelled by the host.' });
        return;
      }

      const roomState = await getOrCreateRoomState(canonicalId, meeting);
      const userId = user?.userId || user?.firebaseUid || socket.id;
      const authoritativeRole = getUserRole(userId, meeting, roomState);

      // Check Meeting Lock (only non-hosts are blocked)
      if (roomState.isLocked && !isHostRole(authoritativeRole)) {
        socket.emit('meeting-locked-error', {
          message: 'This meeting is locked by the host. New participants cannot join.',
        });
        return;
      }

      // Check Waiting Room
      // If waiting room is enabled and user is NOT host or co-host, place in waiting queue
      if (roomState.waitingRoomEnabled && !canModerate(authoritativeRole)) {
        const waitingEntry = {
          socketId: socket.id,
          user: {
            ...user,
            userId,
            name: user?.name || 'Participant',
            email: user?.email || '',
            profilePhoto: user?.profilePhoto || '',
          },
          requestedAt: new Date().toISOString(),
        };

        roomState.waitingParticipants.set(socket.id, waitingEntry);
        logger.info(`User ${waitingEntry.user.name} placed in waiting room for meeting ${canonicalId}`);

        socket.emit('waiting-room-status', {
          inWaitingRoom: true,
          message: 'Please wait, the meeting host will admit you shortly.',
        });

        // Notify host of waiting room request
        if (meeting?.hostId && meeting.hostId !== userId) {
          createNotification({
            userId: meeting.hostId,
            userEmail: meeting.hostEmail,
            type: 'waiting_room_request',
            title: 'Waiting Room Request',
            message: `${waitingEntry.user.name} is waiting to be admitted to "${meeting?.title || 'Meeting'}".`,
            meetingId: canonicalId,
            meetingTitle: meeting?.title || 'Meeting',
            actor: waitingEntry.user,
          });
        }

        broadcastWaitingList(canonicalId);
        return;
      }

      // Directly Admit into Live Room
      await admitUserToLiveRoom(socket, canonicalId, user, authoritativeRole, meeting, roomState);
    });

    /**
     * Helper to establish live participant session
     */
    const admitUserToLiveRoom = async (sock, canonicalId, user, role, meeting, roomState) => {
      const roomKey = `meeting_${canonicalId}`;
      sock.join(roomKey);

      const userId = user?.userId || user?.firebaseUid || sock.id;

      // Extract existing participants
      const existingUsers = [];
      roomState.participants.forEach((userData, existingSocketId) => {
        existingUsers.push({
          socketId: existingSocketId,
          user: userData,
        });
      });

      const sessionId = user?.sessionId || `sess_${sock.id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const nowTs = Date.now();

      // Prevent duplicate participant entries when the same user reconnects
      for (const [existingSocketId, existingParticipant] of roomState.participants.entries()) {
        const isSameUser = (userId && existingParticipant.userId === userId) ||
                           (sessionId && existingParticipant.sessionId === sessionId);
        if (isSameUser && existingSocketId !== sock.id) {
          logger.info(`[Presence] Reconnect detected for user ${existingParticipant.name}. Removing prior socket ${existingSocketId}`);
          roomState.participants.delete(existingSocketId);
          const oldSock = io.sockets.sockets.get(existingSocketId);
          if (oldSock && oldSock.id !== sock.id) {
            oldSock.leave(roomKey);
            oldSock.emit('session-expired', {
              reason: 'reconnected_elsewhere',
              message: 'You have joined this meeting from another tab or window.',
            });
            oldSock.disconnect(true);
          }
        }
      }

      const participantData = {
        socketId: sock.id,
        userId,
        name: user?.name || 'Participant',
        email: user?.email || '',
        profilePhoto: user?.profilePhoto || '',
        role,
        audioEnabled: user?.audioEnabled !== false,
        videoEnabled: user?.videoEnabled !== false,
        isScreenSharing: false,
        isHandRaised: false,
        joinedAt: new Date().toISOString(),
        lastHeartbeatAt: nowTs,
        sessionId,
        status: 'connected',
      };

      currentUserData = participantData;
      roomState.participants.set(sock.id, participantData);
      broadcastMeetingPresence(canonicalId);

      // Record participant joined in database
      recordParticipantConnected(canonicalId, participantData, sessionId).catch((err) => {
        logger.warn('[Presence] Error recording participant connect in DB:', err.message);
      });

      logger.info(`User ${participantData.name} (${role}) joined live room ${canonicalId}. Total live: ${roomState.participants.size}`);

      // Notify host of participant joined
      if (meeting?.hostId && meeting.hostId !== userId) {
        createNotification({
          userId: meeting.hostId,
          userEmail: meeting.hostEmail,
          type: 'participant_joined',
          title: 'Participant Joined',
          message: `${participantData.name} joined "${meeting?.title || 'Meeting'}".`,
          meetingId: canonicalId,
          meetingTitle: meeting?.title || 'Meeting',
          actor: participantData,
        });
      }

      // Notify joining socket of live state including assigned sessionId and heartbeat interval
      sock.emit('admitted-to-meeting', {
        yourSocketId: sock.id,
        sessionId,
        role,
        isLocked: roomState.isLocked,
        waitingRoomEnabled: roomState.waitingRoomEnabled,
        screenShareAllowed: roomState.screenShareAllowed,
        participants: existingUsers,
        heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      });

      // Broadcast user-joined to all other live attendees
      sock.to(roomKey).emit('user-joined', {
        socketId: sock.id,
        user: participantData,
      });

      // If host or co-host, provide initial waiting list
      if (canModerate(role)) {
        const waitingList = Array.from(roomState.waitingParticipants.values());
        sock.emit('waiting-list-update', { waitingParticipants: waitingList });
      }
    };

    /**
     * 2. WAITING ROOM ACTIONS (HOST & CO-HOST ONLY)
     */
    socket.on('admit-participant', async ({ meetingId, targetSocketId }) => {
      const { canonicalId } = await resolveCanonicalMeeting(meetingId);
      const activeId = canonicalId || meetingId;
      const roomState = activeMeetingRooms.get(activeId);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can admit participants.' });
        return;
      }

      const waitingEntry = roomState.waitingParticipants.get(targetSocketId);
      if (!waitingEntry) return;

      roomState.waitingParticipants.delete(targetSocketId);
      broadcastWaitingList(activeId);

      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        const meeting = await getMeetingConfig(activeId);
        await admitUserToLiveRoom(
          targetSocket,
          activeId,
          waitingEntry.user,
          ROLES.PARTICIPANT,
          meeting,
          roomState
        );
      }
    });

    socket.on('reject-participant', async ({ meetingId, targetSocketId }) => {
      const { canonicalId } = await resolveCanonicalMeeting(meetingId);
      const activeId = canonicalId || meetingId;
      const roomState = activeMeetingRooms.get(activeId);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can decline requests.' });
        return;
      }

      roomState.waitingParticipants.delete(targetSocketId);
      broadcastWaitingList(activeId);

      io.to(targetSocketId).emit('rejected-from-meeting', {
        message: 'The meeting host has declined your request to join.',
      });
    });

    socket.on('admit-all', async ({ meetingId }) => {
      const { canonicalId } = await resolveCanonicalMeeting(meetingId);
      const activeId = canonicalId || meetingId;
      const roomState = activeMeetingRooms.get(activeId);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can admit all.' });
        return;
      }

      const meeting = await getMeetingConfig(activeId);
      const waitingEntries = Array.from(roomState.waitingParticipants.values());
      roomState.waitingParticipants.clear();
      broadcastWaitingList(activeId);

      for (const entry of waitingEntries) {
        const targetSocket = io.sockets.sockets.get(entry.socketId);
        if (targetSocket) {
          await admitUserToLiveRoom(
            targetSocket,
            activeId,
            entry.user,
            ROLES.PARTICIPANT,
            meeting,
            roomState
          );
        }
      }
    });

    /**
     * 3. WebRTC SIGNALING (Offer, Answer, ICE Candidates)
     */
    socket.on('webrtc-offer', ({ to, offer }) => {
      io.to(to).emit('webrtc-offer', {
        from: socket.id,
        offer,
      });
    });

    socket.on('webrtc-answer', ({ to, answer }) => {
      io.to(to).emit('webrtc-answer', {
        from: socket.id,
        answer,
      });
    });

    socket.on('webrtc-ice-candidate', ({ to, candidate }) => {
      io.to(to).emit('webrtc-ice-candidate', {
        from: socket.id,
        candidate,
      });
    });

    /**
     * 4. MEDIA STATE SYNCHRONIZATION
     */
    socket.on('toggle-audio', async ({ meetingId, audioEnabled }) => {
      let mid = currentMeetingId;
      if (meetingId) {
        const resolved = await resolveCanonicalMeeting(meetingId);
        if (resolved.canonicalId) mid = resolved.canonicalId;
      }
      if (!mid) return;
      const roomState = activeMeetingRooms.get(mid);
      if (roomState && roomState.participants.has(socket.id)) {
        roomState.participants.get(socket.id).audioEnabled = audioEnabled;
      }
      socket.to(`meeting_${mid}`).emit('user-toggle-audio', {
        socketId: socket.id,
        audioEnabled,
      });
    });

    socket.on('toggle-video', async ({ meetingId, videoEnabled }) => {
      let mid = currentMeetingId;
      if (meetingId) {
        const resolved = await resolveCanonicalMeeting(meetingId);
        if (resolved.canonicalId) mid = resolved.canonicalId;
      }
      if (!mid) return;
      const roomState = activeMeetingRooms.get(mid);
      if (roomState && roomState.participants.has(socket.id)) {
        roomState.participants.get(socket.id).videoEnabled = videoEnabled;
      }
      socket.to(`meeting_${mid}`).emit('user-toggle-video', {
        socketId: socket.id,
        videoEnabled,
      });
    });

    socket.on('toggle-screen-share', async ({ meetingId, isScreenSharing }) => {
      let mid = currentMeetingId;
      if (meetingId) {
        const resolved = await resolveCanonicalMeeting(meetingId);
        if (resolved.canonicalId) mid = resolved.canonicalId;
      }
      if (!mid) return;
      const roomState = activeMeetingRooms.get(mid);
      if (roomState && roomState.participants.has(socket.id)) {
        roomState.participants.get(socket.id).isScreenSharing = isScreenSharing;
      }
      socket.to(`meeting_${mid}`).emit('user-toggle-screen-share', {
        socketId: socket.id,
        isScreenSharing,
      });
    });

    /**
     * 5. RAISE HAND & LOWER HAND (With FIFO Ordered Timestamps)
     */
    socket.on('raise-hand', async ({ meetingId, isHandRaised }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      let participant = null;

      const raisedAt = isHandRaised ? Date.now() : null;

      if (roomState && roomState.participants.has(socket.id)) {
        participant = roomState.participants.get(socket.id);
        participant.isHandRaised = isHandRaised;
        participant.handRaisedAt = raisedAt;
      }

      const userName = participant?.name || 'Participant';

      io.in(`meeting_${mid}`).emit('user-raise-hand', {
        socketId: socket.id,
        isHandRaised,
        userName,
        handRaisedAt: raisedAt,
      });

      if (isHandRaised) {
        // Notify hosts and co-hosts specifically so they can see prompt to lower hand
        roomState?.participants?.forEach((p, sId) => {
          if (canModerate(p.role) && sId !== socket.id) {
            io.to(sId).emit('host-hand-raised-notification', {
              socketId: socket.id,
              userName,
              handRaisedAt: raisedAt,
            });
          }
        });
      }
    });

    socket.on('lower-participant-hand', ({ meetingId, targetSocketId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can lower hands.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.isHandRaised = false;
        target.handRaisedAt = null;
      }

      io.in(`meeting_${mid}`).emit('user-raise-hand', {
        socketId: targetSocketId,
        isHandRaised: false,
        handRaisedAt: null,
        loweredByHost: true,
      });
    });

    socket.on('lower-all-hands', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can lower hands.' });
        return;
      }

      roomState.participants.forEach((p, sId) => {
        if (p.isHandRaised) {
          p.isHandRaised = false;
          p.handRaisedAt = null;
          io.in(`meeting_${mid}`).emit('user-raise-hand', {
            socketId: sId,
            isHandRaised: false,
            handRaisedAt: null,
            loweredByHost: true,
          });
        }
      });
    });

    /**
     * 6. REACTIONS (👍, ❤️, 😂, 👏, 😮, 🎉, 🙌)
     */
    socket.on('send-reaction', ({ meetingId, reaction }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      const allowedReactions = ['👍', '❤️', '😂', '👏', '😮', '🎉', '🙌'];

      if (!allowedReactions.includes(reaction)) return;

      const caller = roomState?.participants?.get(socket.id);
      const userName = caller?.name || 'Participant';

      io.in(`meeting_${mid}`).emit('receive-reaction', {
        socketId: socket.id,
        reaction,
        userName,
        id: 'react_' + Date.now() + Math.random(),
      });
    });

    /**
     * 7. CHAT (PUBLIC & PRIVATE MESSAGES PERSISTED IN MONGODB)
     */
    socket.on('send-chat-message', async ({ meetingId, message }) => {
      const mid = meetingId || currentMeetingId;
      if (!message || !message.text?.trim()) return;

      const roomState = activeMeetingRooms.get(mid);
      const sender = roomState?.participants?.get(socket.id);
      const senderName = sender?.name || message.senderName || 'Participant';
      const senderPhoto = sender?.profilePhoto || message.senderPhoto || '';
      const senderUserId = sender?.userId || '';

      const isPrivate = Boolean(message.isPrivate && message.recipientSocketId);

      const chatPayload = {
        meetingId: mid,
        type: isPrivate ? 'private' : 'user',
        text: message.text.trim(),
        sender: {
          userId: senderUserId,
          name: senderName,
          photo: senderPhoto,
        },
        recipient: isPrivate
          ? {
              userId: message.recipientUserId || '',
              name: message.recipientName || 'Participant',
            }
          : null,
        timestamp: new Date().toISOString(),
      };

      const savedMsg = await saveChatMessage(chatPayload);

      if (isPrivate) {
        // Send only to sender and recipient
        socket.emit('receive-chat-message', { ...savedMsg, socketId: socket.id });
        io.to(message.recipientSocketId).emit('receive-chat-message', {
          ...savedMsg,
          socketId: socket.id,
        });
      } else {
        // Broadcast publicly to entire room
        io.in(`meeting_${mid}`).emit('receive-chat-message', {
          ...savedMsg,
          socketId: socket.id,
        });
      }
    });

    socket.on('get-chat-history', async ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const { connected } = getDbStatus();

      let history = [];
      if (connected) {
        try {
          history = await ChatMessage.find({
            meetingId: mid,
            type: { $nin: ['private', 'system'] },
          })
            .sort({ timestamp: 1 })
            .limit(100)
            .lean();
        } catch (e) {
          logger.error('Error fetching chat history from MongoDB:', e.message);
        }
      } else {
        history = inMemoryChatMessages.filter(
          (m) => m.meetingId === mid && m.type !== 'private' && m.type !== 'system'
        );
      }

      socket.emit('chat-history', { messages: history });
    });

    /**
     * 8. HOST & CO-HOST MODERATION CONTROLS
     */

    // Mute a specific participant
    socket.on('mute-participant', ({ meetingId, targetSocketId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can mute participants.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.audioEnabled = false;
      }

      // Instruct target client to mute hardware audio track
      io.to(targetSocketId).emit('force-mute');

      // Broadcast audio state change to all peers
      io.in(`meeting_${mid}`).emit('user-toggle-audio', {
        socketId: targetSocketId,
        audioEnabled: false,
      });
    });

    // Mute all participants
    socket.on('mute-all-participants', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can mute all.' });
        return;
      }

      roomState.participants.forEach((p, sId) => {
        if (sId !== socket.id && !isHostRole(p.role)) {
          p.audioEnabled = false;
          io.to(sId).emit('force-mute');
          io.in(`meeting_${mid}`).emit('user-toggle-audio', {
            socketId: sId,
            audioEnabled: false,
          });
        }
      });
    });

    // Remove participant from meeting
    socket.on('remove-participant', ({ meetingId, targetSocketId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can remove participants.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (isHostRole(target?.role)) {
        socket.emit('moderation-error', { message: 'The host cannot be removed.' });
        return;
      }

      // Instruct target to disconnect
      io.to(targetSocketId).emit('force-disconnect', {
        message: 'You were removed from the meeting by the host.',
      });

      roomState.participants.delete(targetSocketId);
      io.in(`meeting_${mid}`).emit('user-left', { socketId: targetSocketId });
      broadcastMeetingPresence(mid);
    });

    // Make Co-Host (HOST ONLY)
    socket.on('assign-co-host', async ({ meetingId, targetSocketId, targetUserId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the meeting host can assign co-hosts.' });
        return;
      }

      roomState.coHosts.add(targetUserId);

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.role = ROLES.CO_HOST;
      }

      // Persist in MongoDB
      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId: mid }, { meetingCode: mid }] },
          { $addToSet: { coHosts: targetUserId } }
        );
      }

      io.in(`meeting_${mid}`).emit('role-changed', {
        socketId: targetSocketId,
        targetUserId,
        newRole: ROLES.CO_HOST,
      });
    });

    // Remove Co-Host (HOST ONLY)
    socket.on('remove-co-host', async ({ meetingId, targetSocketId, targetUserId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the meeting host can remove co-hosts.' });
        return;
      }

      roomState.coHosts.delete(targetUserId);

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.role = ROLES.PARTICIPANT;
      }

      // Persist in MongoDB
      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId: mid }, { meetingCode: mid }] },
          { $pull: { coHosts: targetUserId } }
        );
      }

      io.in(`meeting_${mid}`).emit('role-changed', {
        socketId: targetSocketId,
        targetUserId,
        newRole: ROLES.PARTICIPANT,
      });
    });

    // Lock / Unlock Meeting (HOST ONLY)
    socket.on('lock-meeting', async ({ meetingId, isLocked }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the meeting host can lock or unlock the meeting.' });
        return;
      }

      roomState.isLocked = isLocked;

      // Persist in MongoDB
      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId: mid }, { meetingCode: mid }] },
          { $set: { isLocked } }
        );
      }

      io.in(`meeting_${mid}`).emit('meeting-lock-changed', { isLocked });
    });

    // Toggle Screen Sharing Permission (HOST ONLY)
    socket.on('toggle-screen-share-permission', async ({ meetingId, allowed }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the host can adjust screen share permissions.' });
        return;
      }

      roomState.screenShareAllowed = allowed;

      // Persist in MongoDB
      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId: mid }, { meetingCode: mid }] },
          { $set: { 'settings.participantScreenShare': allowed } }
        );
      }

      io.in(`meeting_${mid}`).emit('screen-share-permission-changed', { allowed });
    });

    // End Meeting for Everyone (HOST ONLY)
    socket.on('end-meeting-for-all', async ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the host can end the meeting for everyone.' });
        return;
      }

      // Mark completed in MongoDB
      const { connected } = getDbStatus();
      if (connected) {
        await Meeting.findOneAndUpdate(
          { $or: [{ meetingId: mid }, { meetingCode: mid }] },
          { $set: { status: 'completed' } }
        );
      }

      // Broadcast meeting ended event to everyone in the room
      io.in(`meeting_${mid}`).emit('meeting-ended-by-host');

      // Clean up room state
      activeMeetingRooms.delete(mid);
      broadcastMeetingPresence(mid);
    });

    /**
     * 8b. PARTICIPANT PRESENCE HEARTBEAT
     */
    socket.on('meeting-heartbeat', async ({ meetingId, sessionId }) => {
      const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
      const activeId = canonicalId || meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(activeId);

      if (!roomState || !roomState.participants.has(socket.id)) {
        socket.emit('session-expired', {
          reason: 'session_not_found',
          message: 'Your meeting session has ended.',
        });
        return;
      }

      const participant = roomState.participants.get(socket.id);
      participant.lastHeartbeatAt = Date.now();
      participant.status = 'connected';
      if (sessionId && !participant.sessionId) {
        participant.sessionId = sessionId;
      }

      updateParticipantHeartbeat(activeId, participant.sessionId || sessionId, participant.userId).catch(() => {});

      socket.emit('meeting-heartbeat-ack', {
        serverTime: Date.now(),
        status: 'active',
      });
    });

    /**
     * 9. LEAVE ROOM / DISCONNECT HANDLING
     */
    const handleLeaveRoom = async (reason = 'left') => {
      if (!currentMeetingId) return;

      const roomKey = `meeting_${currentMeetingId}`;
      socket.leave(roomKey);

      const roomState = activeMeetingRooms.get(currentMeetingId);
      if (roomState) {
        // Remove from waiting queue if pending
        if (roomState.waitingParticipants.has(socket.id)) {
          roomState.waitingParticipants.delete(socket.id);
          broadcastWaitingList(currentMeetingId);
        }

        // Remove from active live participants
        if (roomState.participants.has(socket.id)) {
          const departingUser = roomState.participants.get(socket.id);
          roomState.participants.delete(socket.id);

          logger.info(`Participant ${departingUser.name} (${socket.id}) ${reason} meeting ${currentMeetingId}. Remaining: ${roomState.participants.size}`);

          // Broadcast peer disconnection
          socket.to(roomKey).emit('user-left', {
            socketId: socket.id,
            reason,
            userId: departingUser.userId,
          });

          // Record participant disconnected in database
          recordParticipantDisconnected(currentMeetingId, departingUser, reason).catch((err) => {
            logger.warn('[Presence] Error recording participant disconnect in DB:', err.message);
          });

          broadcastMeetingPresence(currentMeetingId);
        }

        // If meeting is empty, auto-close and clean up
        if (roomState.participants.size === 0 && roomState.waitingParticipants.size === 0) {
          logger.info(`All participants left meeting ${currentMeetingId}. Auto-closing meeting session.`);
          activeMeetingRooms.delete(currentMeetingId);
          broadcastMeetingPresence(currentMeetingId);
          autoCloseMeetingIfEmpty(currentMeetingId).catch((err) => {
            logger.warn('[Presence] Error auto-closing empty room in DB:', err.message);
          });
        }
      }

      currentMeetingId = null;
      currentUserData = null;
    };

    socket.on('leave-room', () => handleLeaveRoom('left'));

    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (reason: ${reason})`);
      handleLeaveRoom('disconnected');
    });
  });
};

export const getActiveRoomsCount = () => activeMeetingRooms.size;
export const getActiveRooms = () => activeMeetingRooms;
