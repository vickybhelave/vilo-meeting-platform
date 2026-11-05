import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import User, { inMemoryUsers } from '../models/User.js';
import ChatMessage, { inMemoryChatMessages } from '../models/ChatMessage.js';
import { getDbStatus } from '../config/db.js';
import { verifyFirebaseToken } from '../config/firebase.js';
import { upsertTrustedUser } from '../services/authService.js';
import { createNotification, setNotificationSocketIO } from '../services/notificationService.js';
import {
  getMeetingByIdOrCode,
  validateMeetingJoinEligibility,
  setLiveMeetingChecker,
  recordParticipantConnected,
  recordParticipantDisconnected,
  updateParticipantHeartbeat,
  autoCloseMeetingIfEmpty,
} from '../services/meetingService.js';
import {
  createPoll,
  getPollsForMeeting,
  findPollById,
  castVote,
  updatePollStatus,
  togglePollLiveResults,
  deletePoll,
  checkAndExpirePolls,
} from '../services/pollService.js';
import { generateMeetingAiSummaryService, finalizeAndSummarizeMeeting } from '../services/aiSummaryService.js';
import { transcribeAudioChunk } from '../services/sttService.js';
import { spoolAudioChunk, processPendingSpoolForMeeting } from '../services/audioSpoolService.js';
import { transliterateHindiToHinglish } from '../utils/hinglishTransliteration.js';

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
const emptyRoomGraceTimers = new Map(); // canonicalMeetingId => timeoutId for empty room auto-close grace period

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

export const isHostRole = (r) => {
  if (!r || typeof r !== 'string') return false;
  return r.toLowerCase() === 'host';
};
export const isCoHostRole = (r) => {
  if (!r || typeof r !== 'string') return false;
  const lower = r.toLowerCase().replace(/[-_]/g, '');
  return lower === 'cohost';
};
export const canModerate = (r) => isHostRole(r) || isCoHostRole(r);

export const isMeetingHost = (roomState, socketId, participant) => {
  if (!participant && roomState && socketId) {
    participant = roomState.participants?.get(socketId);
  }
  if (!participant) return false;
  if (isHostRole(participant.role)) return true;
  if (roomState?.hostUserId && (participant.userId === roomState.hostUserId || participant.firebaseUid === roomState.hostUserId)) {
    return true;
  }
  return false;
};

/**
 * Helper to determine user role authoritatively
 */
const getUserRole = (userId, meeting, roomState, isHostClaim = false, userEmail = '') => {
  const hasAuthoritativeHost = Boolean(meeting?.hostId && meeting.hostId !== 'host' && meeting.hostId !== '');
  const hostEmailMatches = Boolean(
    meeting?.hostEmail &&
    userEmail &&
    meeting.hostEmail.toLowerCase() === userEmail.toLowerCase()
  );

  if (hasAuthoritativeHost || meeting?.hostEmail) {
    if (userId === meeting.hostId || userId === meeting.host?.userId || hostEmailMatches) {
      return ROLES.HOST;
    }
    if (
      meeting.coHosts?.includes(userId) ||
      (roomState && roomState.coHosts?.has(userId))
    ) {
      return ROLES.CO_HOST;
    }
    return ROLES.PARTICIPANT;
  }

  // Dynamic / in-memory or ad-hoc meeting rooms: only assign host if explicitly claimed by creator
  if (roomState) {
    if (roomState.hostUserId && roomState.hostUserId === userId) {
      return ROLES.HOST;
    }
    if (!roomState.hostUserId && isHostClaim) {
      roomState.hostUserId = userId;
      if (meeting) {
        meeting.hostId = userId;
        if (meeting.host) meeting.host.userId = userId;
      }
      return ROLES.HOST;
    }
    if (roomState.coHosts?.has(userId)) {
      return ROLES.CO_HOST;
    }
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

  // Server-side active poll duration deadline checker (every 2.5s)
  setInterval(async () => {
    try {
      const expiredPolls = await checkAndExpirePolls();
      if (Array.isArray(expiredPolls) && expiredPolls.length > 0) {
        for (const expiredPoll of expiredPolls) {
          const mid = expiredPoll.meetingId;
          logger.info(`[Socket] Poll ${expiredPoll.pollId} duration expired. Broadcasting closed state to meeting_${mid}.`);
          io.in(`meeting_${mid}`).emit('poll:closed', { meetingId: mid, poll: expiredPoll });
          io.in(`meeting_${mid}`).emit('poll:updated', { meetingId: mid, poll: expiredPoll });
        }
      }
    } catch (err) {
      // background safety
    }
  }, 2500);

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

        const timeoutEventId = `leave_${socketId}_${now}_${Math.random().toString(36).substring(2, 6)}`;
        const timeoutPayload = {
          eventId: timeoutEventId,
          meetingId: canonicalId,
          socketId,
          reason: 'heartbeat_timeout',
          userId: participant.userId,
          participantName: participant.name || 'Participant',
          user: participant,
          timestamp: now,
        };

        // Notify other room participants
        io.in(`meeting_${canonicalId}`).emit('user-left', timeoutPayload);
        io.in(`meeting_${canonicalId}`).emit('participant:left', timeoutPayload);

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

    const emitToRoom = (targetRoomId, event, data, exceptSender = false) => {
      const room1 = `meeting_${targetRoomId}`;
      let broadcaster = exceptSender ? socket.to(room1) : io.in(room1);

      if (currentMeetingId && currentMeetingId !== targetRoomId) {
        const room2 = `meeting_${currentMeetingId}`;
        broadcaster = broadcaster.to(room2);
      }

      broadcaster.emit(event, data);
    };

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
          chatAllowed: meeting?.settings?.chatEnabled !== false,
          waitingRoomEnabled: Boolean(meeting?.settings?.waitingRoom),
          removedUserIds: new Set(),
          rejectedUserIds: new Set(),
          breakoutRooms: new Map(),
          breakoutAssignments: new Map(),
          isRecording: false,
          recordingStartedBy: null,
          auditLog: [],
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
    socket.on('join-room', async (payload = {}, callback) => {
      const { meetingId, user, isHost, token, passcode } = payload;
      if (!meetingId) {
        if (typeof callback === 'function') callback({ error: 'meetingId is required' });
        return;
      }

      // Mandatory Authentication Verification: Token must be provided and valid
      const authToken =
        token ||
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : null);

      if (!authToken) {
        logger.warn(`[Socket] Unauthenticated join-room rejected for meeting ${meetingId} (socket: ${socket.id})`);
        socket.emit('meeting-error', {
          code: 'AUTH_REQUIRED',
          message: 'Google authentication required before joining this meeting.',
        });
        if (typeof callback === 'function') callback({ error: 'Authentication required' });
        return;
      }

      let decodedToken;
      try {
        decodedToken = await verifyFirebaseToken(authToken);
      } catch (authErr) {
        logger.warn(`[Socket] Invalid token in join-room for meeting ${meetingId}: ${authErr.message}`);
        socket.emit('meeting-error', {
          code: 'AUTH_INVALID',
          message: 'Invalid or expired Google authentication session. Please sign in again.',
        });
        if (typeof callback === 'function') callback({ error: 'Invalid authentication session' });
        return;
      }

      // Authoritative user resolution in DB / Memory
      const authenticatedUid = decodedToken.uid;
      const authenticatedEmail = (decodedToken.email || '').toLowerCase().trim();
      let authenticatedUser = null;

      try {
        const { connected } = getDbStatus();
        if (connected) {
          authenticatedUser = await User.findOne({
            $or: [{ firebaseUid: authenticatedUid }, { email: authenticatedEmail }],
          });
        } else {
          for (const u of inMemoryUsers.values()) {
            if (u.firebaseUid === authenticatedUid || (authenticatedEmail && u.email?.toLowerCase() === authenticatedEmail)) {
              authenticatedUser = u;
              break;
            }
          }
        }

        if (!authenticatedUser) {
          authenticatedUser = await upsertTrustedUser({
            firebaseUid: authenticatedUid,
            email: decodedToken.email,
            name: decodedToken.name,
            profilePhoto: decodedToken.picture,
          });
        }
      } catch (userErr) {
        logger.warn(`[Socket] Error resolving authenticated user in join-room: ${userErr.message}`);
      }

      const { canonicalId, meeting } = await resolveCanonicalMeeting(meetingId);
      currentMeetingId = canonicalId;

      // Validate Meeting Join Eligibility (Status, Cancellation, Completed, Passcode, Host restrictions)
      const eligibility = await validateMeetingJoinEligibility(
        canonicalId || meetingId,
        authenticatedUser || { firebaseUid: authenticatedUid, email: authenticatedEmail },
        passcode || ''
      );

      if (!eligibility.allowed) {
        socket.emit('meeting-error', {
          code: eligibility.status || 'JOIN_FORBIDDEN',
          message: eligibility.message || 'You are not authorized to join this meeting.',
        });
        if (typeof callback === 'function') callback({ error: eligibility.message || 'Cannot join meeting' });
        return;
      }

      const roomState = await getOrCreateRoomState(canonicalId, meeting);
      roomState.canonicalId = canonicalId;
      if (meetingId && meetingId !== canonicalId) {
        activeMeetingRooms.set(meetingId, roomState);
      }

      if (emptyRoomGraceTimers.has(canonicalId)) {
        clearTimeout(emptyRoomGraceTimers.get(canonicalId));
        emptyRoomGraceTimers.delete(canonicalId);
        logger.info(`Participant joined meeting ${canonicalId}. Cancelled empty room auto-close timer.`);
      }

      // Authoritative user identity: userId is strictly the verified Firebase UID
      const userId = authenticatedUid;
      const authoritativeRole = getUserRole(
        userId,
        meeting,
        roomState,
        Boolean(isHost || user?.role === 'HOST'),
        authenticatedEmail
      );

      // Check if user was previously removed by host
      if (roomState.removedUserIds && roomState.removedUserIds.has(userId)) {
        socket.emit('meeting-error', {
          message: 'You were removed from this meeting by the host and cannot rejoin.',
        });
        if (typeof callback === 'function') {
          callback({ error: 'You were removed from this meeting by the host and cannot rejoin.' });
        }
        return;
      }

      // Check Meeting Lock (only non-hosts are blocked)
      if (roomState.isLocked && !isHostRole(authoritativeRole)) {
        socket.emit('meeting-locked-error', {
          message: 'This meeting is locked by the host. New participants cannot join.',
        });
        if (typeof callback === 'function') {
          callback({ error: 'This meeting is locked by the host.' });
        }
        return;
      }

      // Resolve profile photo from authenticated identity or payload
      const resolvedProfilePhoto =
        authenticatedUser?.profilePhoto ||
        decodedToken.picture ||
        user?.profilePhoto ||
        user?.photoURL ||
        user?.photo ||
        '';

      const enrichedUser = {
        ...user,
        userId,
        firebaseUid: userId,
        email: authenticatedEmail,
        name: (user?.name && user.name.trim()) || authenticatedUser?.name || decodedToken.name || 'Participant',
        profilePhoto: resolvedProfilePhoto,
        photoURL: resolvedProfilePhoto,
        photo: resolvedProfilePhoto,
      };

      // Check Waiting Room
      // If waiting room is enabled and user is NOT host or co-host, place in waiting queue
      if (roomState.waitingRoomEnabled && !canModerate(authoritativeRole)) {
        const waitingEntry = {
          socketId: socket.id,
          user: {
            ...enrichedUser,
            userId,
            name: user?.name || 'Participant',
            email: user?.email || '',
            profilePhoto: resolvedProfilePhoto,
            photoURL: resolvedProfilePhoto,
            photo: resolvedProfilePhoto,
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
        if (typeof callback === 'function') {
          callback({ inWaitingRoom: true, role: authoritativeRole });
        }
        return;
      }

      // Directly Admit into Live Room
      await admitUserToLiveRoom(socket, canonicalId, enrichedUser, authoritativeRole, meeting, roomState, callback, meetingId);
    });

    /**
     * Helper to establish live participant session
     */
    const admitUserToLiveRoom = async (sock, canonicalId, user, role, meeting, roomState, callback, rawMeetingId = null) => {
      const roomKey = `meeting_${canonicalId}`;
      sock.join(roomKey);
      if (rawMeetingId && rawMeetingId !== canonicalId) {
        sock.join(`meeting_${rawMeetingId}`);
      }

      const userId = user?.userId || user?.firebaseUid || sock.id;

      const sessionId = user?.sessionId || `sess_${sock.id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const nowTs = Date.now();

      // 1. Prevent duplicate participant entries when reconnecting: clean up prior socket for this participant
      for (const [existingSocketId, existingParticipant] of roomState.participants.entries()) {
        const isSameParticipant =
          (sessionId && existingParticipant.sessionId === sessionId) ||
          (userId && existingParticipant.userId === userId);
        if (isSameParticipant && existingSocketId !== sock.id) {
          logger.info(`[Presence] Reconnect detected for user ${existingParticipant.name} (session: ${sessionId}). Evicting prior socket ${existingSocketId}`);
          roomState.participants.delete(existingSocketId);

          // Broadcast user-left for the old socket so existing peers remove it immediately
          const staleLeavePayload = {
            socketId: existingSocketId,
            eventId: `leave_stale_${existingSocketId}_${nowTs}`,
            participantName: existingParticipant.name,
            user: existingParticipant,
            timestamp: nowTs,
          };
          sock.to(roomKey).emit('user-left', staleLeavePayload);
          sock.to(roomKey).emit('participant:left', staleLeavePayload);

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

      // 2. Extract existing participants (excluding joining socket)
      const existingUsers = [];
      roomState.participants.forEach((userData, existingSocketId) => {
        if (existingSocketId === sock.id) return;
        existingUsers.push({
          socketId: existingSocketId,
          user: userData,
        });
      });

      const resolvedPhoto =
        user?.profilePhoto ||
        user?.photoURL ||
        user?.photo ||
        user?.picture ||
        user?.avatar ||
        '';

      const participantData = {
        socketId: sock.id,
        userId,
        name: user?.name || 'Participant',
        email: user?.email || '',
        profilePhoto: resolvedPhoto,
        photoURL: resolvedPhoto,
        photo: resolvedPhoto,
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


      // Notify joining socket of live state including assigned sessionId and heartbeat interval
      sock.emit('admitted-to-meeting', {
        yourSocketId: sock.id,
        sessionId,
        role,
        isLocked: roomState.isLocked,
        waitingRoomEnabled: roomState.waitingRoomEnabled,
        screenShareAllowed: roomState.screenShareAllowed,
        chatAllowed: roomState.chatAllowed !== false,
        audioLocked: Boolean(roomState.participantsAudioLocked),
        videoLocked: Boolean(roomState.participantsVideoLocked),
        participants: existingUsers,
        heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      });

      const joinEventId = `join_${sock.id}_${nowTs}_${Math.random().toString(36).substring(2, 6)}`;
      const joinPayload = {
        eventId: joinEventId,
        meetingId: canonicalId,
        socketId: sock.id,
        user: participantData,
        participantName: participantData.name || 'Participant',
        timestamp: nowTs,
      };

      // Broadcast user-joined to all other live attendees
      sock.to(roomKey).emit('user-joined', joinPayload);

      // If host or co-host, provide initial waiting list
      if (canModerate(role)) {
        const waitingList = Array.from(roomState.waitingParticipants.values());
        sock.emit('waiting-list-update', { waitingParticipants: waitingList });
      }

      // Synchronize current meeting polls for late joiners
      getPollsForMeeting(canonicalId, userId, canModerate(role))
        .then((polls) => {
          sock.emit('poll:list', { meetingId: canonicalId, polls });
        })
        .catch((err) => {
          logger.warn('[Presence] Error sending initial polls to participant:', err.message);
        });

      // Synchronize existing meeting conversation transcripts for late joiners / reconnected users
      (async () => {
        let history = [];
        const { connected: isDbConn } = getDbStatus();
        if (isDbConn) {
          try {
            const doc = await Meeting.findOne({
              $or: [{ meetingId: canonicalId }, { meetingCode: canonicalId }],
            }).select('transcripts').lean();
            if (doc && Array.isArray(doc.transcripts)) {
              history = doc.transcripts;
            }
          } catch (e) {}
        }
        if (history.length === 0) {
          const mem = inMemoryMeetings.find((m) => m.meetingId === canonicalId || m.meetingCode === canonicalId);
          if (mem && Array.isArray(mem.transcripts)) {
            history = mem.transcripts;
          }
        }
        if (history.length > 0) {
          sock.emit('transcript:history', { transcripts: history });
        }
      })();

      if (typeof callback === 'function') {
        callback({ success: true, role, canonicalId });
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
      if (roomState && isScreenSharing && roomState.screenShareAllowed === false) {
        const participant = roomState.participants.get(socket.id);
        const isHost = isMeetingHost(roomState, socket.id, participant);
        if (!isHost) {
          socket.emit('moderation-error', { message: 'Screen sharing has been disabled by the host.' });
          return;
        }
      }
      if (roomState && roomState.participants.has(socket.id)) {
        roomState.participants.get(socket.id).isScreenSharing = isScreenSharing;
      }
      socket.to(`meeting_${mid}`).emit('user-toggle-screen-share', {
        socketId: socket.id,
        isScreenSharing,
      });
    });

    /**
     * 5. RAISE HAND & LOWER HAND (With FIFO Ordered Timestamps & Sound Events)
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
      const now = Date.now();
      const eventId = `hand_${socket.id}_${isHandRaised ? 'raised' : 'lowered'}_${now}_${Math.random().toString(36).substring(2, 6)}`;
      const handPayload = {
        eventId,
        meetingId: mid,
        socketId: socket.id,
        isHandRaised,
        userName,
        participantName: userName,
        handRaisedAt: raisedAt,
        timestamp: now,
      };

      io.in(`meeting_${mid}`).emit('user-raise-hand', handPayload);
      if (isHandRaised) {
        io.in(`meeting_${mid}`).emit('hand:raised', handPayload);
      } else {
        io.in(`meeting_${mid}`).emit('hand:lowered', handPayload);
      }

      if (isHandRaised) {
        // Notify hosts and co-hosts specifically so they can see prompt to lower hand
        roomState?.participants?.forEach((p, sId) => {
          if (canModerate(p.role) && sId !== socket.id) {
            io.to(sId).emit('host-hand-raised-notification', {
              eventId,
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

      const now = Date.now();
      const lowerEventId = `hand_${targetSocketId}_lowered_${now}_${Math.random().toString(36).substring(2, 6)}`;
      const lowerPayload = {
        eventId: lowerEventId,
        meetingId: mid,
        socketId: targetSocketId,
        isHandRaised: false,
        handRaisedAt: null,
        loweredByHost: true,
        userName: target?.name || 'Participant',
        participantName: target?.name || 'Participant',
        timestamp: now,
      };

      io.in(`meeting_${mid}`).emit('user-raise-hand', lowerPayload);
      io.in(`meeting_${mid}`).emit('hand:lowered', lowerPayload);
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

      const now = Date.now();
      roomState.participants.forEach((p, sId) => {
        if (p.isHandRaised) {
          p.isHandRaised = false;
          p.handRaisedAt = null;
          const lowerPayload = {
            eventId: `hand_${sId}_lowered_${now}_${Math.random().toString(36).substring(2, 6)}`,
            meetingId: mid,
            socketId: sId,
            isHandRaised: false,
            handRaisedAt: null,
            loweredByHost: true,
            userName: p.name || 'Participant',
            participantName: p.name || 'Participant',
            timestamp: now,
          };
          io.in(`meeting_${mid}`).emit('user-raise-hand', lowerPayload);
          io.in(`meeting_${mid}`).emit('hand:lowered', lowerPayload);
        }
      });
    });

    /**
     * 6. REACTIONS (❤️, 😂, 😍, 👏, 🔥, 🎉, 👍, 😮, 🙌) WITH BURSTS & SENDER VALIDATION
     */
    const reactionRateLimits = new Map();
    const burstRateLimits = new Map();
    const chatRateLimits = new Map();

    const checkRateLimit = (limiterMap, sId, maxCount = 12, windowMs = 3000) => {
      const now = Date.now();
      let record = limiterMap.get(sId);
      if (!record || now > record.resetAt) {
        record = { count: 1, resetAt: now + windowMs };
        limiterMap.set(sId, record);
        return false;
      }
      record.count += 1;
      return record.count > maxCount;
    };

    const handleReaction = (data, callback) => {
      const { meetingId, reaction, emoji, isBurst = false, burstCount = 12 } = data || {};
      const targetEmoji = emoji || reaction;
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      const allowedReactions = ['❤️', '😂', '😍', '👏', '🔥', '🎉', '👍', '😮', '🙌'];

      if (!targetEmoji || !allowedReactions.includes(targetEmoji)) {
        if (typeof callback === 'function') callback({ error: 'Invalid reaction emoji' });
        return;
      }

      // Sender must belong to the meeting
      if (!mid || !roomState || !roomState.participants?.has(socket.id)) {
        if (typeof callback === 'function') callback({ error: 'Sender does not belong to meeting' });
        return;
      }

      // Rate limit single reactions vs bursts
      const isBurstMode = Boolean(isBurst);
      const rateLimitHit = isBurstMode
        ? checkRateLimit(burstRateLimits, socket.id, 5, 3000)
        : checkRateLimit(reactionRateLimits, socket.id, 15, 3000);

      if (rateLimitHit) {
        socket.emit('rate-limit-exceeded', {
          type: 'reaction',
          message: isBurstMode ? 'Burst rate limit exceeded' : 'Reaction rate limit exceeded',
        });
        if (typeof callback === 'function') callback({ error: 'Rate limit exceeded' });
        return;
      }

      const caller = roomState.participants.get(socket.id);
      const userName = caller?.name || 'Participant';
      const participantId = caller?.userId || socket.id;
      const eventId = 'react_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
      const serverTimestamp = Date.now();

      const payload = {
        meetingId: mid,
        socketId: socket.id,
        participantId,
        userId: participantId,
        userName,
        reaction: targetEmoji,
        emoji: targetEmoji,
        eventId,
        id: eventId,
        timestamp: serverTimestamp,
        serverTimestamp,
        isBurst: isBurstMode,
        burstCount: isBurstMode ? Math.min(15, Math.max(8, Number(burstCount) || 12)) : 1,
      };

      emitToRoom(mid, 'receive-reaction', payload);
      emitToRoom(mid, 'reaction:received', payload);
      if (typeof callback === 'function') callback({ success: true, eventId, timestamp: serverTimestamp });
    };

    socket.on('send-reaction', handleReaction);
    socket.on('reaction:send', handleReaction);

    /**
     * 7. CHAT (PUBLIC & PRIVATE MESSAGES PERSISTED WITH SIZE LIMITS & SANITIZATION)
     */
    const handleChatMessage = async (payload, callback) => {
      const mid = payload?.meetingId || currentMeetingId;
      const rawMsg = payload?.message || payload || {};
      const rawText = typeof rawMsg.text === 'string' ? rawMsg.text : typeof payload?.text === 'string' ? payload.text : '';

      if (!rawText || !rawText.trim()) {
        if (typeof callback === 'function') callback({ error: 'Message text cannot be empty' });
        return;
      }

      // Check max length limit (2,000 characters)
      if (rawText.length > 2000) {
        socket.emit('chat-error', { message: 'Message cannot exceed 2,000 characters.' });
        if (typeof callback === 'function') callback({ error: 'Message cannot exceed 2,000 characters' });
        return;
      }

      // Rate limiting: max 10 messages per 5s
      if (checkRateLimit(chatRateLimits, socket.id, 10, 5000)) {
        socket.emit('rate-limit-exceeded', {
          type: 'chat',
          message: 'You are sending messages too quickly. Please wait a moment.',
        });
        if (typeof callback === 'function') callback({ error: 'Rate limit exceeded' });
        return;
      }

      const roomState = activeMeetingRooms.get(mid);
      const sender = roomState?.participants?.get(socket.id);

      // Feature: Host-Controlled Live Meeting Chat
      // If chat is disabled (roomState.chatAllowed === false), ONLY the meeting host can send chat messages.
      if (roomState && roomState.chatAllowed === false) {
        const isHost = sender ? isMeetingHost(roomState, socket.id, sender) : false;
        if (!isHost) {
          socket.emit('chat-error', {
            message: 'Chat has been disabled by the host. Only the host can send messages.',
          });
          if (typeof callback === 'function') {
            callback({ error: 'Chat has been disabled by the host. Only the host can send messages.' });
          }
          return;
        }
      }

      const senderName = sender?.name || rawMsg.senderName || 'Participant';
      const senderPhoto = sender?.profilePhoto || rawMsg.senderPhoto || '';
      const senderUserId = sender?.userId || '';

      // HTML and script tag sanitization
      const sanitizedText = rawText
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');

      const isPrivate = Boolean(
        rawMsg.isPrivate ||
        payload?.isPrivate ||
        rawMsg.type === 'private' ||
        payload?.type === 'private' ||
        rawMsg.recipientSocketId ||
        payload?.recipientSocketId ||
        rawMsg.recipientUserId ||
        payload?.recipientUserId
      );

      let targetRecipientSocketId = null;
      let recipientParticipant = null;

      // Authoritative verification of recipient membership in active meeting
      if (isPrivate) {
        if (!roomState || !roomState.participants) {
          socket.emit('chat-error', { message: 'Meeting room not found or inactive.' });
          if (typeof callback === 'function') callback({ error: 'Meeting room not found or inactive.' });
          return;
        }

        const candidateSocketId = rawMsg.recipientSocketId || payload?.recipientSocketId;
        const candidateUserId = rawMsg.recipientUserId || payload?.recipientUserId;

        if (candidateSocketId && roomState.participants.has(candidateSocketId)) {
          targetRecipientSocketId = candidateSocketId;
          recipientParticipant = roomState.participants.get(candidateSocketId);
        } else if (candidateUserId) {
          for (const [sId, p] of roomState.participants.entries()) {
            if (p.userId === candidateUserId || p.sessionId === candidateUserId) {
              targetRecipientSocketId = sId;
              recipientParticipant = p;
              break;
            }
          }
        }

        if (!recipientParticipant || !targetRecipientSocketId) {
          socket.emit('chat-error', { message: 'Recipient is not currently in this meeting.' });
          if (typeof callback === 'function') callback({ error: 'Recipient is not currently in this meeting.' });
          return;
        }

        // Prevent sending private messages to self
        if (targetRecipientSocketId === socket.id || (senderUserId && recipientParticipant.userId === senderUserId)) {
          socket.emit('chat-error', { message: 'You cannot send private messages to yourself.' });
          if (typeof callback === 'function') callback({ error: 'You cannot send private messages to yourself.' });
          return;
        }
      }

      const authoritativeRecipient = isPrivate
        ? {
            userId: recipientParticipant.userId || '',
            name: recipientParticipant.name || 'Participant',
            photo: recipientParticipant.profilePhoto || recipientParticipant.photo || '',
            socketId: targetRecipientSocketId,
          }
        : null;

      const chatPayload = {
        meetingId: mid,
        type: isPrivate ? 'private' : 'user',
        text: sanitizedText,
        sender: {
          userId: senderUserId,
          name: senderName,
          photo: senderPhoto,
          socketId: socket.id,
        },
        recipient: authoritativeRecipient,
        timestamp: new Date().toISOString(),
      };

      const savedMsg = await saveChatMessage(chatPayload);

      if (isPrivate) {
        // Privacy Enforcement: Emit ONLY to sender and intended recipient.
        // Never broadcast to meeting room channel or third-party attendees.
        socket.emit('receive-chat-message', { ...savedMsg, socketId: socket.id });
        socket.emit('chat:message', { ...savedMsg, socketId: socket.id });

        io.to(targetRecipientSocketId).emit('receive-chat-message', {
          ...savedMsg,
          socketId: socket.id,
        });
        io.to(targetRecipientSocketId).emit('chat:message', {
          ...savedMsg,
          socketId: socket.id,
        });
      } else {
        // Group Everyone Chat: Broadcast to entire meeting room
        emitToRoom(mid, 'receive-chat-message', {
          ...savedMsg,
          socketId: socket.id,
        });
        emitToRoom(mid, 'chat:message', {
          ...savedMsg,
          socketId: socket.id,
        });
      }

      if (typeof callback === 'function') callback({ success: true, message: savedMsg });
    };

    socket.on('send-chat-message', handleChatMessage);
    socket.on('chat:send', handleChatMessage);

    const handleChatHistory = async ({ meetingId }, callback) => {
      const mid = meetingId || currentMeetingId;
      const { connected } = getDbStatus();
      const roomState = activeMeetingRooms.get(mid);
      const requester = roomState?.participants?.get(socket.id);
      const requesterUserId = requester?.userId || '';

      let history = [];
      if (connected) {
        try {
          // Security: Retrieve public user messages AND only private messages where requester is sender or recipient
          const filter = {
            meetingId: mid,
            type: { $ne: 'system' },
            $or: [
              { type: 'user' },
              ...(requesterUserId
                ? [
                    { 'sender.userId': requesterUserId },
                    { 'recipient.userId': requesterUserId },
                  ]
                : []),
            ],
          };

          history = await ChatMessage.find(filter)
            .sort({ timestamp: 1 })
            .limit(150)
            .lean();
        } catch (e) {
          logger.error('Error fetching chat history from MongoDB:', e.message);
        }
      } else {
        history = inMemoryChatMessages.filter((m) => {
          if (m.meetingId !== mid || m.type === 'system') return false;
          if (m.type === 'user') return true;
          if (m.type === 'private') {
            return (
              requesterUserId &&
              (m.sender?.userId === requesterUserId ||
                m.recipient?.userId === requesterUserId)
            );
          }
          return false;
        });
      }

      if (typeof callback === 'function') {
        callback({ messages: history });
      }
      socket.emit('chat-history', { messages: history });
      socket.emit('chat:history', { messages: history });
    };

    socket.on('get-chat-history', handleChatHistory);
    socket.on('chat:history', handleChatHistory);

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
      if (!target) return;

      // IMMUNITY: Host can NEVER be muted
      if (isMeetingHost(roomState, targetSocketId, target)) {
        socket.emit('moderation-error', { message: 'The meeting host cannot be muted.' });
        return;
      }

      target.audioEnabled = false;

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

      roomState.participantsAudioLocked = true;

      roomState.participants.forEach((p, sId) => {
        // IMMUNITY: Strictly exclude the host and caller
        const isTargetHost = isMeetingHost(roomState, sId, p);
        if (sId !== socket.id && !isTargetHost) {
          p.audioEnabled = false;
          io.to(sId).emit('force-mute', { locked: true, reason: 'host_muted_all' });
          io.in(`meeting_${mid}`).emit('user-toggle-audio', {
            socketId: sId,
            audioEnabled: false,
          });
        }
      });
    });

    // Allow all participants to unmute their microphones
    socket.on('allow-unmute', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can allow unmuting.' });
        return;
      }

      roomState.participantsAudioLocked = false;
      io.in(`meeting_${mid}`).emit('allow-unmute');
    });

    // Stop a specific participant's camera
    socket.on('stop-participant-video', ({ meetingId, targetSocketId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can stop participant cameras.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (!target) return;

      // IMMUNITY: Host camera can NEVER be stopped
      if (isMeetingHost(roomState, targetSocketId, target)) {
        socket.emit('moderation-error', { message: 'The meeting host camera cannot be stopped.' });
        return;
      }

      target.videoEnabled = false;

      // Instruct target client to mute hardware video track
      io.to(targetSocketId).emit('force-stop-video', { locked: true, reason: 'host_stopped_video' });

      // Broadcast video state change to all peers
      io.in(`meeting_${mid}`).emit('user-toggle-video', {
        socketId: targetSocketId,
        videoEnabled: false,
      });
    });

    // Stop all participants' cameras
    socket.on('stop-all-cameras', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can stop all cameras.' });
        return;
      }

      roomState.participantsVideoLocked = true;

      roomState.participants.forEach((p, sId) => {
        // IMMUNITY: Strictly exclude the host and caller
        const isTargetHost = isMeetingHost(roomState, sId, p);
        if (sId !== socket.id && !isTargetHost) {
          p.videoEnabled = false;
          io.to(sId).emit('force-stop-video', { locked: true, reason: 'host_stopped_cameras' });
          io.in(`meeting_${mid}`).emit('user-toggle-video', {
            socketId: sId,
            videoEnabled: false,
          });
        }
      });
    });

    // Allow all participants to turn on their cameras
    socket.on('allow-camera', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can allow cameras.' });
        return;
      }

      roomState.participantsVideoLocked = false;
      io.in(`meeting_${mid}`).emit('allow-camera');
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
      if (isMeetingHost(roomState, targetSocketId, target)) {
        socket.emit('moderation-error', { message: 'The host cannot be removed.' });
        return;
      }

      // Add to removed users set to prevent immediate re-joining
      if (target?.userId) {
        roomState.removedUserIds.add(target.userId);
      }

      // Instruct target to disconnect
      io.to(targetSocketId).emit('force-disconnect', {
        message: 'You were removed from the meeting by the host.',
      });
      io.to(targetSocketId).emit('removed-from-meeting', {
        message: 'You were removed from the meeting by the host.',
      });

      const now = Date.now();
      const removeEventId = `leave_${targetSocketId}_${now}_${Math.random().toString(36).substring(2, 6)}`;
      const removePayload = {
        eventId: removeEventId,
        meetingId: mid,
        socketId: targetSocketId,
        reason: 'removed_by_host',
        userId: target?.userId,
        participantName: target?.name || 'Participant',
        user: target,
        timestamp: now,
      };

      roomState.participants.delete(targetSocketId);
      emitToRoom(mid, 'user-left', removePayload);
      emitToRoom(mid, 'participant:left', removePayload);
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

    // Toggle Chat Permission (HOST ONLY)
    socket.on('toggle-chat-permission', async ({ meetingId, allowed }, callback) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) {
        if (typeof callback === 'function') callback({ error: 'Meeting room not found' });
        return;
      }

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the meeting host can adjust chat permissions.' });
        if (typeof callback === 'function') callback({ error: 'Only the meeting host can adjust chat permissions' });
        return;
      }

      const isAllowed = Boolean(allowed);
      roomState.chatAllowed = isAllowed;

      // Persist in MongoDB & memory for reconnecting users
      const { connected } = getDbStatus();
      if (connected) {
        try {
          await Meeting.findOneAndUpdate(
            { $or: [{ meetingId: mid }, { meetingCode: mid }] },
            { $set: { 'settings.chatEnabled': isAllowed } }
          );
        } catch (e) {
          logger.warn(`[Moderation] Error saving chatEnabled in DB: ${e.message}`);
        }
      } else {
        const memM = inMemoryMeetings.find(
          (m) => m.meetingId === mid || m.meetingCode === mid || String(m._id) === mid
        );
        if (memM) {
          if (!memM.settings) memM.settings = {};
          memM.settings.chatEnabled = isAllowed;
        }
      }

      // Broadcast immediately to every connected participant in this meeting room
      io.in(`meeting_${mid}`).emit('chat-permission-changed', {
        allowed: isAllowed,
        chatAllowed: isAllowed,
        updatedBy: {
          userId: caller.userId,
          name: caller.name,
        },
      });

      if (typeof callback === 'function') callback({ success: true, chatAllowed: isAllowed });
    });

    // Toggle Waiting Room at runtime (HOST ONLY)
    socket.on('toggle-waiting-room', async ({ meetingId, enabled }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can change waiting room settings.' });
        return;
      }

      roomState.waitingRoomEnabled = Boolean(enabled);
      emitToRoom(mid, 'waiting-room-changed', { enabled: roomState.waitingRoomEnabled });
    });

    // Transfer Host Privileges (HOST ONLY)
    socket.on('transfer-host', async ({ meetingId, targetSocketId, targetUserId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !isHostRole(caller.role)) {
        socket.emit('moderation-error', { message: 'Only the meeting host can transfer host privileges.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (!target) return;

      caller.role = ROLES.CO_HOST;
      target.role = ROLES.HOST;
      roomState.hostUserId = targetUserId;

      emitToRoom(mid, 'host-transferred', {
        previousHostSocketId: socket.id,
        newHostSocketId: targetSocketId,
        newHostUserId: targetUserId,
        newHostName: target.name,
      });

      emitToRoom(mid, 'role-changed', {
        socketId: targetSocketId,
        targetUserId,
        role: ROLES.HOST,
        newRole: ROLES.HOST,
      });
      emitToRoom(mid, 'role-changed', {
        socketId: socket.id,
        targetUserId: caller.userId,
        role: ROLES.CO_HOST,
        newRole: ROLES.CO_HOST,
      });
    });

    // Meeting Recording Broadcast
    socket.on('recording:start', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can start meeting recording.' });
        return;
      }

      roomState.isRecording = true;
      roomState.recordingStartedBy = caller.name;

      emitToRoom(mid, 'recording:started', {
        startedBy: caller.name,
        startedAt: Date.now(),
      });
    });

    socket.on('recording:stop', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can stop meeting recording.' });
        return;
      }

      roomState.isRecording = false;
      roomState.recordingStartedBy = null;

      emitToRoom(mid, 'recording:stopped', {
        stoppedBy: caller.name,
        stoppedAt: Date.now(),
      });
    });

    // Live Captions Streaming
    socket.on('caption:send', ({ meetingId, text, language, speakerName, isFinal }) => {
      const mid = meetingId || currentMeetingId;
      if (!text || typeof text !== 'string' || !text.trim()) return;

      const roomState = activeMeetingRooms.get(mid);
      const caller = roomState?.participants?.get(socket.id);
      const name = speakerName || caller?.name || 'Speaker';

      // Always transliterate Hindi Devanagari into conversational Roman Hinglish
      const processedText = transliterateHindiToHinglish(text.trim()).slice(0, 500);

      emitToRoom(mid, 'caption:stream', {
        id: 'cap_' + Date.now() + Math.random().toString(36).substring(2, 6),
        socketId: socket.id,
        speakerName: name,
        text: processedText,
        language: language || 'hi-IN',
        isFinal: isFinal !== undefined ? Boolean(isFinal) : true,
        timestamp: Date.now(),
      }, true);
    });

    // Live Transcription Segment Broadcast & Persistence (Verbatim Multi-Participant Capture)
    socket.on('transcript:send', async ({ meetingId, transcript }) => {
      const mid = meetingId || currentMeetingId;
      if (!mid || !transcript || !transcript.text || !transcript.text.trim()) return;

      const roomState = activeMeetingRooms.get(mid);
      const caller = roomState?.participants?.get(socket.id);
      const name = transcript.speaker || caller?.name || caller?.user?.name || 'Participant';
      const uid = transcript.speakerId || caller?.userId || caller?.user?.firebaseUid || socket.id;

      const segment = {
        id: transcript.id || `tr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        speaker: name,
        speakerId: uid,
        text: transcript.text.trim(),
        timestamp: transcript.timestamp ? new Date(transcript.timestamp) : new Date(),
        offsetSeconds: typeof transcript.offsetSeconds === 'number' ? transcript.offsetSeconds : 0,
      };

      // 1. Save to MongoDB (with deduplication)
      const { connected } = getDbStatus();
      if (connected) {
        try {
          await Meeting.findOneAndUpdate(
            {
              $or: [{ meetingId: mid }, { meetingCode: mid }],
              'transcripts.id': { $ne: segment.id },
            },
            { $push: { transcripts: segment } }
          );
        } catch (dbErr) {
          logger.warn(`[Socket Transcript] Error saving segment to DB: ${dbErr.message}`);
        }
      }

      // 2. Save to In-Memory Meetings
      const memMeeting = inMemoryMeetings.find((m) => m.meetingId === mid || m.meetingCode === mid);
      if (memMeeting) {
        if (!memMeeting.transcripts) memMeeting.transcripts = [];
        if (!memMeeting.transcripts.some((t) => t.id === segment.id)) {
          memMeeting.transcripts.push(segment);
        }
      }

      // 3. Broadcast verbatim transcript to all room participants
      emitToRoom(mid, 'transcript:new', segment, true);
    });

    // Live Audio Chunk Stream from participant (Multilingual Indian Speech Recognition)
    socket.on('transcript:audio-chunk', async (data, ackCallback) => {
      const mid = data?.meetingId || currentMeetingId;
      if (!mid || !data?.audioBase64) {
        if (typeof ackCallback === 'function') ackCallback({ success: false, error: 'Missing audio data' });
        return;
      }

      const roomState = activeMeetingRooms.get(mid);
      const caller = roomState?.participants?.get(socket.id);
      const name = data.speaker || caller?.name || caller?.user?.name || 'Participant';
      const uid = data.speakerId || caller?.userId || caller?.user?.firebaseUid || socket.id;

      const chunkId = data.chunkId || `chk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const sequenceIndex = Number(data.sequenceIndex) || 0;

      // 1. ATOMIC DISK WRITE-AHEAD LOG (WAL):
      // Persist chunk to disk before acknowledging or processing
      try {
        await spoolAudioChunk({
          meetingId: mid,
          chunkId,
          sequenceIndex,
          speaker: name,
          speakerId: uid,
          mimeType: data.mimeType || 'audio/webm',
          languageHint: data.languageHint || 'multilingual',
          timestamp: data.timestamp ? new Date(data.timestamp) : new Date(),
          audioBase64: data.audioBase64,
        });
      } catch (spoolErr) {
        logger.error(`[Socket STT Spool] Failed to durably store chunk ${chunkId} to disk: ${spoolErr.message}`);
        if (typeof ackCallback === 'function') {
          ackCallback({
            success: false,
            error: `Durable storage failure: ${spoolErr.message}`,
            retryable: true,
            chunkId,
          });
        }
        return;
      }

      // Check DB connectivity: if MongoDB is disconnected, chunk is safe on disk WAL!
      const { connected } = getDbStatus();
      if (!connected) {
        logger.warn(`[Socket STT Spool] MongoDB disconnected. Chunk ${chunkId} preserved safely on disk WAL.`);
        if (typeof ackCallback === 'function') {
          ackCallback({
            success: true,
            durablyStored: true,
            chunkId,
            sequenceIndex,
            pendingDb: true,
          });
        }
        return;
      }

      // If MongoDB is connected, drain and process pending spool
      try {
        const audioBuffer = Buffer.from(data.audioBase64, 'base64');
        const segment = await transcribeAudioChunk({
          meetingId: mid,
          audioBuffer,
          mimeType: data.mimeType || 'audio/webm',
          speakerName: name,
          speakerId: uid,
          chunkId,
          sequenceIndex,
          timestamp: data.timestamp ? new Date(data.timestamp) : new Date(),
          languageHint: data.languageHint || 'multilingual',
        });

        if (segment && segment.text) {
          const finalSegment = {
            id: segment.id,
            speaker: segment.speaker,
            speakerId: segment.speakerId,
            text: segment.text,
            timestamp: segment.timestamp,
            language: segment.language || 'auto',
            engine: segment.engine || 'multimodal',
            chunkId: segment.id,
            sequenceIndex: segment.sequenceIndex || 0,
            isVerbatim: true,
          };

          // 1. Save to MongoDB
          await Meeting.findOneAndUpdate(
            {
              $or: [{ meetingId: mid }, { meetingCode: mid }],
              'transcripts.id': { $ne: finalSegment.id },
            },
            { $push: { transcripts: finalSegment } }
          );

          // 2. Save to In-Memory
          const memMeeting = inMemoryMeetings.find((m) => m.meetingId === mid || m.meetingCode === mid);
          if (memMeeting) {
            if (!memMeeting.transcripts) memMeeting.transcripts = [];
            if (!memMeeting.transcripts.some((t) => t.id === finalSegment.id)) {
              memMeeting.transcripts.push(finalSegment);
            }
          }

          // 3. Clean up confirmed local WAL file
          try {
            const root = path.resolve(process.cwd(), 'data/spool');
            const seqPadded = String(Math.max(0, sequenceIndex)).padStart(6, '0');
            const walPath = path.join(root, mid, `${seqPadded}_${chunkId}.wal`);
            if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
          } catch (_) {}

          // 4. Broadcast verbatim transcript to all room participants
          emitToRoom(mid, 'transcript:new', finalSegment, true);

          if (typeof ackCallback === 'function') {
            ackCallback({ success: true, durablyStored: true, segment: finalSegment });
          }
        } else {
          // If chunk is queued for retry due to rate limit, KEEP disk WAL file intact!
          const isQueued = Boolean(segment?.queued || segment?.rateLimited);

          if (!isQueued) {
            // Only delete WAL file for genuine silence without human speech
            try {
              const root = path.resolve(process.cwd(), 'data/spool');
              const seqPadded = String(Math.max(0, sequenceIndex)).padStart(6, '0');
              const walPath = path.join(root, mid, `${seqPadded}_${chunkId}.wal`);
              if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
            } catch (_) {}
          }

          if (typeof ackCallback === 'function') {
            ackCallback({
              success: true,
              durablyStored: true,
              isSilence: !isQueued,
              queued: isQueued,
              rateLimited: Boolean(segment?.rateLimited),
              chunkId,
            });
          }
        }
      } catch (err) {
        logger.error(`[Socket STT Chunk] Error processing chunk ${chunkId}: ${err.message}`);
        const isQuota =
          err?.status === 429 ||
          err?.message?.includes('429') ||
          err?.message?.includes('quota') ||
          err?.message?.includes('RESOURCE_EXHAUSTED');

        if (typeof ackCallback === 'function') {
          if (isQuota) {
            // Chunk is safely on disk WAL; do not spam client retry
            ackCallback({ success: true, durablyStored: true, isSilence: true, rateLimited: true, chunkId });
          } else {
            // Chunk is on disk WAL, can retry
            ackCallback({ success: true, durablyStored: true, error: err.message, retryable: true, chunkId });
          }
        }
      }
    });

    // Request transcript history for late joiners or reconnected users
    socket.on('transcript:get-history', async ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      if (!mid) return;

      let history = [];
      const { connected } = getDbStatus();
      if (connected) {
        try {
          const doc = await Meeting.findOne({
            $or: [{ meetingId: mid }, { meetingCode: mid }],
          }).select('transcripts').lean();
          if (doc && Array.isArray(doc.transcripts)) {
            history = doc.transcripts;
          }
        } catch (e) {}
      }
      if (history.length === 0) {
        const mem = inMemoryMeetings.find((m) => m.meetingId === mid || m.meetingCode === mid);
        if (mem && Array.isArray(mem.transcripts)) {
          history = mem.transcripts;
        }
      }

      socket.emit('transcript:history', { transcripts: history });
    });

    // Network Quality Broadcast
    socket.on('network-quality-update', ({ meetingId, quality }) => {
      const mid = meetingId || currentMeetingId;
      if (!quality) return;

      emitToRoom(mid, 'participant-network-quality', {
        socketId: socket.id,
        quality,
      }, true);
      emitToRoom(mid, 'network-quality-update', {
        socketId: socket.id,
        quality,
      }, true);
    });

    /**
     * 8c. BREAKOUT ROOMS
     */
    socket.on('breakout:create-rooms', ({ meetingId, rooms }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts can manage breakout rooms.' });
        return;
      }

      roomState.breakoutRooms = new Map();
      (rooms || []).forEach((r) => {
        roomState.breakoutRooms.set(r.id, {
          id: r.id,
          name: r.name,
          participants: new Set(),
        });
      });

      emitToRoom(mid, 'breakout:rooms-created', {
        rooms: Array.from(roomState.breakoutRooms.values()).map((r) => ({
          id: r.id,
          name: r.name,
          participantCount: r.participants.size,
        })),
      });
    });

    socket.on('breakout:assign-participants', ({ meetingId, assignments }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts can assign breakout rooms.' });
        return;
      }

      roomState.breakoutAssignments = new Map(Object.entries(assignments || {}));
      emitToRoom(mid, 'breakout:assignments-updated', {
        assignments: Object.fromEntries(roomState.breakoutAssignments.entries()),
      });
    });

    socket.on('breakout:open-all', ({ meetingId, durationMinutes }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts can open breakout rooms.' });
        return;
      }

      const roomsList = Array.from(roomState.breakoutRooms.values()).map((r) => ({
        id: r.id,
        name: r.name,
      }));

      emitToRoom(mid, 'breakout:rooms-opened', {
        rooms: roomsList,
        assignments: Object.fromEntries(roomState.breakoutAssignments?.entries?.() || []),
        durationMinutes: durationMinutes || 15,
        openedAt: Date.now(),
      });
    });

    socket.on('breakout:join-room', ({ meetingId, breakoutId }, callback) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState || !roomState.breakoutRooms.has(breakoutId)) {
        if (typeof callback === 'function') callback({ error: 'Breakout room not found' });
        return;
      }

      const breakout = roomState.breakoutRooms.get(breakoutId);
      breakout.participants.add(socket.id);

      const breakoutSubRoom = `meeting_${mid}_breakout_${breakoutId}`;
      socket.join(breakoutSubRoom);

      socket.to(breakoutSubRoom).emit('breakout:user-joined', {
        socketId: socket.id,
        user: roomState.participants.get(socket.id),
        breakoutId,
      });

      socket.emit('breakout:joined-success', {
        breakoutId,
        roomName: breakout.name,
      });

      if (typeof callback === 'function') {
        callback({ success: true, breakoutId, roomName: breakout.name });
      }
    });

    socket.on('breakout:leave-room', ({ meetingId, breakoutId }, callback) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) {
        if (typeof callback === 'function') callback({ success: true });
        return;
      }

      if (breakoutId && roomState.breakoutRooms.has(breakoutId)) {
        const breakout = roomState.breakoutRooms.get(breakoutId);
        breakout.participants.delete(socket.id);
        const breakoutSubRoom = `meeting_${mid}_breakout_${breakoutId}`;
        socket.leave(breakoutSubRoom);
        socket.to(breakoutSubRoom).emit('breakout:user-left', {
          socketId: socket.id,
          breakoutId,
        });
      }

      socket.emit('breakout:returned-to-main');
      if (typeof callback === 'function') {
        callback({ success: true });
      }
    });

    socket.on('breakout:close-all', ({ meetingId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) {
        socket.emit('moderation-error', { message: 'Only hosts can close breakout rooms.' });
        return;
      }

      roomState.breakoutRooms.forEach((b) => {
        b.participants.forEach((sId) => {
          const s = io.sockets.sockets.get(sId);
          if (s) {
            s.leave(`meeting_${mid}_breakout_${b.id}`);
          }
        });
        b.participants.clear();
      });

      emitToRoom(mid, 'breakout:rooms-closed', {
        message: 'The host has ended breakout rooms. All participants have returned to the main room.',
      });
    });

    socket.on('breakout:broadcast-message', ({ meetingId, message }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || !canModerate(caller.role)) return;

      emitToRoom(mid, 'breakout:announcement', {
        message: String(message || '').trim().slice(0, 500),
        sender: caller.name,
        timestamp: Date.now(),
      });
    });

    // End Meeting for Everyone (HOST ONLY)
    socket.on('end-meeting-for-all', async ({ meetingId }) => {
      try {
        const { meeting, canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        if (!mid) return;

        let roomState = activeMeetingRooms.get(mid);
        if (!roomState && meetingId) roomState = activeMeetingRooms.get(meetingId);
        if (!roomState && currentMeetingId) roomState = activeMeetingRooms.get(currentMeetingId);

        const caller = roomState?.participants?.get(socket.id) || currentUserData;
        const isHost =
          (caller && isHostRole(caller.role)) ||
          (meeting && (currentUserData?.userId === meeting.hostId || socket.handshake?.auth?.userId === meeting.hostId));

        if (!isHost) {
          socket.emit('moderation-error', { message: 'Only the host can end the meeting for everyone.' });
          return;
        }

        // Mark completed in MongoDB
        const { connected } = getDbStatus();
        if (connected) {
          await Meeting.findOneAndUpdate(
            { $or: [{ meetingId: mid }, { meetingCode: mid }, { meetingId: canonicalId }] },
            { $set: { status: 'completed' } }
          );
        }

        // Auto-generate Full-Duration AI Summary in background (waits for chunks, recovers failed chunks, Map-Reduce)
        finalizeAndSummarizeMeeting(canonicalId || mid, {
          maxWaitMs: 10000,
          onProgress: (prog) => {
            emitToRoom(mid, 'meeting:summary-progress', prog, true);
            if (canonicalId && canonicalId !== mid) emitToRoom(canonicalId, 'meeting:summary-progress', prog, true);
          },
        }).then((summary) => {
          if (summary) {
            emitToRoom(mid, 'meeting:summary-ready', { summary }, true);
            if (canonicalId && canonicalId !== mid) emitToRoom(canonicalId, 'meeting:summary-ready', { summary }, true);
          }
        }).catch((aiErr) => {
          logger.warn(`[Socket] Auto Full-Duration AI Summary notice on end-meeting-for-all: ${aiErr.message}`);
        });

        // Broadcast meeting ended event to everyone in the room across all key variants
        io.in(`meeting_${mid}`).emit('meeting-ended-by-host');
        if (canonicalId && canonicalId !== mid) {
          io.in(`meeting_${canonicalId}`).emit('meeting-ended-by-host');
        }
        if (meetingId && meetingId !== mid && meetingId !== canonicalId) {
          io.in(`meeting_${meetingId}`).emit('meeting-ended-by-host');
        }

        // Also emit directly to every participant socket in roomState to guarantee delivery
        if (roomState && roomState.participants) {
          roomState.participants.forEach((_, pSockId) => {
            const pSock = io.sockets.sockets.get(pSockId);
            if (pSock && pSock.id !== socket.id) {
              pSock.emit('meeting-ended-by-host');
            }
          });
        }

        // Notify caller socket
        socket.emit('meeting-ended-by-host');

        // Clean up room state
        activeMeetingRooms.delete(mid);
        if (canonicalId) activeMeetingRooms.delete(canonicalId);
        if (meetingId) activeMeetingRooms.delete(meetingId);
        broadcastMeetingPresence(mid);
      } catch (err) {
        logger.error('[Socket] end-meeting-for-all error:', err.message);
      }
    });

    /**
     * 8b. LIVE POLLS REAL-TIME EVENTS
     */
    // Request all polls for a meeting
    socket.on('poll:get-all', async ({ meetingId }, callback) => {
      try {
        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        if (!mid) {
          if (typeof callback === 'function') callback({ error: 'meetingId is required' });
          return;
        }

        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;
        const userId = caller?.userId || socket.id;
        const isMod = canModerate(caller?.role);

        const polls = await getPollsForMeeting(mid, userId, isMod);
        socket.emit('poll:list', { meetingId: mid, polls });
        if (typeof callback === 'function') callback({ success: true, polls });
      } catch (err) {
        logger.error('[Socket] poll:get-all error:', err.message);
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    // Create a new poll (Host / Co-Host only)
    socket.on('poll:create', async (data, callback) => {
      try {
        const {
          meetingId,
          question,
          options,
          type = 'single',
          isAnonymous = false,
          showResultsLive = true,
          allowChangeVote = false,
          closingMode = 'manual',
          durationMinutes = null,
          status = 'active',
        } = data || {};

        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;

        if (!caller || !canModerate(caller.role)) {
          const errMsg = 'Only hosts and co-hosts can create polls.';
          socket.emit('moderation-error', { message: errMsg });
          if (typeof callback === 'function') callback({ error: errMsg });
          return;
        }

        const newPoll = await createPoll({
          meetingId: mid,
          question,
          options,
          type,
          isAnonymous,
          showResultsLive,
          allowChangeVote,
          closingMode,
          durationMinutes,
          status: status || 'active',
          createdBy: {
            userId: caller.userId || socket.id,
            name: caller.name || 'Host',
            email: caller.email || '',
            role: caller.role || 'HOST',
          },
        });

        // Broadcast to all participants in this meeting room
        io.in(`meeting_${mid}`).emit('poll:created', {
          meetingId: mid,
          poll: newPoll,
        });

        // If newly created poll is active, trigger new-active toast notification
        if (newPoll.status === 'active') {
          io.in(`meeting_${mid}`).emit('poll:new-active', {
            meetingId: mid,
            poll: newPoll,
          });
        }

        if (typeof callback === 'function') callback({ success: true, poll: newPoll });
      } catch (err) {
        logger.error('[Socket] poll:create error:', err.message);
        socket.emit('poll:error', { message: err.message });
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    // Cast a vote
    socket.on('poll:vote', async ({ meetingId, pollId, optionIds }, callback) => {
      try {
        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;

        const voterId = caller?.userId || caller?.sessionId || socket.id;
        const voterName = caller?.name || 'Participant';
        const voterEmail = caller?.email || '';

        const result = await castVote({
          meetingId: mid,
          pollId,
          voterId,
          voterName,
          voterEmail,
          optionIds,
        });

        // Broadcast updated poll metrics in real-time to everyone in the room
        // NOTE: result.poll is sanitized without user-specific voting state
        io.in(`meeting_${mid}`).emit('poll:updated', {
          meetingId: mid,
          pollId,
          poll: result.poll,
          totalVoters: result.poll.totalVoters,
          options: result.poll.options,
        });

        // Send voter-specific confirmation exclusively to the voter socket
        socket.emit('poll:vote-confirmed', {
          meetingId: mid,
          pollId,
          voterId,
          optionIds: result.optionIds,
          poll: result.voterPoll || result.poll,
        });

        if (typeof callback === 'function') callback({ success: true, ...result });
      } catch (err) {
        logger.error('[Socket] poll:vote error:', err.message);
        socket.emit('poll:error', { message: err.message, pollId });
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    // Launch a draft poll
    socket.on('poll:launch', async ({ meetingId, pollId }, callback) => {
      try {
        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;

        if (!caller || !canModerate(caller.role)) {
          const errMsg = 'Only hosts and co-hosts can launch polls.';
          socket.emit('moderation-error', { message: errMsg });
          if (typeof callback === 'function') callback({ error: errMsg });
          return;
        }

        const updatedPoll = await updatePollStatus({
          meetingId: mid,
          pollId,
          status: 'active',
          actorId: caller.userId,
          actorData: {
            name: caller.name || 'Host',
            role: caller.role || 'HOST',
          },
        });

        io.in(`meeting_${mid}`).emit('poll:launched', { meetingId: mid, poll: updatedPoll });
        io.in(`meeting_${mid}`).emit('poll:updated', { meetingId: mid, poll: updatedPoll });
        io.in(`meeting_${mid}`).emit('poll:new-active', { meetingId: mid, poll: updatedPoll });

        if (typeof callback === 'function') callback({ success: true, poll: updatedPoll });
      } catch (err) {
        logger.error('[Socket] poll:launch error:', err.message);
        socket.emit('poll:error', { message: err.message });
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    // Close an active poll
    socket.on('poll:close', async ({ meetingId, pollId }, callback) => {
      try {
        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;

        const poll = await findPollById(pollId, mid);
        if (!poll) {
          const errMsg = 'Poll not found.';
          socket.emit('poll:error', { message: errMsg, pollId });
          if (typeof callback === 'function') callback({ error: errMsg });
          return;
        }

        const isCreator = caller?.userId && poll.createdBy?.userId === caller.userId;
        const isMod = caller && canModerate(caller.role);

        if (!isMod && !isCreator) {
          const errMsg = 'Only the poll creator or meeting hosts can close this poll.';
          socket.emit('moderation-error', { message: errMsg });
          if (typeof callback === 'function') callback({ error: errMsg });
          return;
        }

        const updatedPoll = await updatePollStatus({
          meetingId: mid,
          pollId,
          status: 'closed',
          actorId: caller?.userId || socket.id,
          actorData: {
            name: caller?.name || 'Host',
            role: caller?.role || 'HOST',
          },
        });

        io.in(`meeting_${mid}`).emit('poll:closed', { meetingId: mid, poll: updatedPoll });
        io.in(`meeting_${mid}`).emit('poll:updated', { meetingId: mid, poll: updatedPoll });

        if (typeof callback === 'function') callback({ success: true, poll: updatedPoll });
      } catch (err) {
        logger.error('[Socket] poll:close error:', err.message);
        socket.emit('poll:error', { message: err.message });
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    // Toggle live results visibility
    socket.on('poll:toggle-results', async ({ meetingId, pollId, showResultsLive }, callback) => {
      try {
        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;

        if (!caller || !canModerate(caller.role)) {
          const errMsg = 'Only hosts and co-hosts can change poll visibility.';
          socket.emit('moderation-error', { message: errMsg });
          if (typeof callback === 'function') callback({ error: errMsg });
          return;
        }

        const updatedPoll = await togglePollLiveResults({
          meetingId: mid,
          pollId,
          showResultsLive,
          actorId: caller.userId,
        });

        io.in(`meeting_${mid}`).emit('poll:updated', { meetingId: mid, poll: updatedPoll });

        if (typeof callback === 'function') callback({ success: true, poll: updatedPoll });
      } catch (err) {
        logger.error('[Socket] poll:toggle-results error:', err.message);
        socket.emit('poll:error', { message: err.message });
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    // Delete a poll
    socket.on('poll:delete', async ({ meetingId, pollId }, callback) => {
      try {
        const { canonicalId } = await resolveCanonicalMeeting(meetingId || currentMeetingId);
        const mid = canonicalId || meetingId || currentMeetingId;
        const roomState = activeMeetingRooms.get(mid);
        const caller = roomState?.participants?.get(socket.id) || currentUserData;

        if (!caller || !canModerate(caller.role)) {
          const errMsg = 'Only hosts and co-hosts can delete polls.';
          socket.emit('moderation-error', { message: errMsg });
          if (typeof callback === 'function') callback({ error: errMsg });
          return;
        }

        await deletePoll({ meetingId: mid, pollId });

        io.in(`meeting_${mid}`).emit('poll:deleted', { meetingId: mid, pollId });

        if (typeof callback === 'function') callback({ success: true, pollId });
      } catch (err) {
        logger.error('[Socket] poll:delete error:', err.message);
        socket.emit('poll:error', { message: err.message });
        if (typeof callback === 'function') callback({ error: err.message });
      }
    });

    /**
     * 8c. PARTICIPANT PRESENCE HEARTBEAT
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

          const now = Date.now();
          const leaveEventId = `leave_${socket.id}_${now}_${Math.random().toString(36).substring(2, 6)}`;
          const leavePayload = {
            eventId: leaveEventId,
            meetingId: currentMeetingId,
            socketId: socket.id,
            reason,
            userId: departingUser.userId,
            participantName: departingUser.name || 'Participant',
            user: departingUser,
            timestamp: now,
          };

          // Broadcast peer disconnection to room and direct to all active remaining participants
          socket.to(roomKey).emit('user-left', leavePayload);
          socket.to(roomKey).emit('participant:left', leavePayload);
          io.to(roomKey).emit('user-left', leavePayload);
          io.to(roomKey).emit('participant:left', leavePayload);
          for (const remainingSocketId of roomState.participants.keys()) {
            if (remainingSocketId !== socket.id) {
              io.to(remainingSocketId).emit('user-left', leavePayload);
              io.to(remainingSocketId).emit('participant:left', leavePayload);
            }
          }

          // Record participant disconnected in database
          recordParticipantDisconnected(currentMeetingId, departingUser, reason).catch((err) => {
            logger.warn('[Presence] Error recording participant disconnect in DB:', err.message);
          });

          broadcastMeetingPresence(currentMeetingId);
        }

        // If meeting is empty, auto-close and clean up with 60s grace period (prevents accidental close on page refresh)
        if (roomState.participants.size === 0 && roomState.waitingParticipants.size === 0) {
          logger.info(`All participants left meeting ${currentMeetingId}. Scheduling auto-close in 60s grace period.`);
          if (emptyRoomGraceTimers.has(currentMeetingId)) {
            clearTimeout(emptyRoomGraceTimers.get(currentMeetingId));
          }
          const closeMeetingId = currentMeetingId;
          const timerId = setTimeout(() => {
            emptyRoomGraceTimers.delete(closeMeetingId);
            const currentState = activeMeetingRooms.get(closeMeetingId);
            if (!currentState || (currentState.participants.size === 0 && currentState.waitingParticipants.size === 0)) {
              logger.info(`Grace period expired for empty meeting ${closeMeetingId}. Auto-closing meeting session.`);
              activeMeetingRooms.delete(closeMeetingId);
              broadcastMeetingPresence(closeMeetingId);
              autoCloseMeetingIfEmpty(closeMeetingId).catch((err) => {
                logger.warn('[Presence] Error auto-closing empty room in DB:', err.message);
              });
            }
          }, 60000);
          emptyRoomGraceTimers.set(currentMeetingId, timerId);
        }
      }

      currentMeetingId = null;
      currentUserData = null;
    };

    socket.on('leave-room', () => handleLeaveRoom('left'));
    socket.on('cut-meeting', () => handleLeaveRoom('left'));

    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (reason: ${reason})`);
      handleLeaveRoom('disconnected');
    });
  });
};

export const getActiveRoomsCount = () => activeMeetingRooms.size;
export const getActiveRooms = () => activeMeetingRooms;
