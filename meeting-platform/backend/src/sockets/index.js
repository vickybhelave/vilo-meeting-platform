import { logger } from '../utils/logger.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import ChatMessage, { inMemoryChatMessages } from '../models/ChatMessage.js';
import { getDbStatus } from '../config/db.js';

// In-memory active meeting room tracking
// Map: meetingId => {
//   participants: Map(socketId => { socketId, user, role, audioEnabled, videoEnabled, isScreenSharing, isHandRaised }),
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
  const { connected } = getDbStatus();
  if (connected) {
    return await Meeting.findOne({
      $or: [{ meetingId }, { meetingCode: meetingId.toLowerCase() }],
    }).lean();
  }
  return inMemoryMeetings.find(
    (m) => m.meetingId === meetingId || m.meetingCode === meetingId.toLowerCase()
  ) || null;
};

/**
 * Helper to determine user role authoritatively
 */
const getUserRole = (userId, meeting, roomState) => {
  if (!userId || !meeting) return 'attendee';
  if (userId === meeting.hostId || userId === meeting.host?.userId) {
    return 'host';
  }
  if (
    meeting.coHosts?.includes(userId) ||
    (roomState && roomState.coHosts.has(userId))
  ) {
    return 'co-host';
  }
  return 'attendee';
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

  logger.info('Initializing Advanced WebRTC & Real-Time Meeting Sockets...');

  io.on('connection', (socket) => {
    logger.info(`Socket client connected: ${socket.id}`);

    let currentMeetingId = null;
    let currentUserData = null;

    /**
     * Get or initialize active room state
     */
    const getOrCreateRoomState = async (meetingId) => {
      if (!activeMeetingRooms.has(meetingId)) {
        const meeting = await getMeetingConfig(meetingId);
        const coHostsSet = new Set(meeting?.coHosts || []);

        activeMeetingRooms.set(meetingId, {
          participants: new Map(),
          waitingParticipants: new Map(),
          coHosts: coHostsSet,
          isLocked: Boolean(meeting?.isLocked),
          screenShareAllowed: meeting?.settings?.participantScreenShare !== false,
          waitingRoomEnabled: Boolean(meeting?.settings?.waitingRoom),
        });
      }
      return activeMeetingRooms.get(meetingId);
    };

    /**
     * Helper to broadcast waiting list to hosts and co-hosts
     */
    const broadcastWaitingList = (meetingId) => {
      const roomState = activeMeetingRooms.get(meetingId);
      if (!roomState) return;

      const waitingList = Array.from(roomState.waitingParticipants.values());

      roomState.participants.forEach((p, sId) => {
        if (p.role === 'host' || p.role === 'co-host') {
          io.to(sId).emit('waiting-list-update', { waitingParticipants: waitingList });
        }
      });
    };

    /**
     * 1. JOIN ROOM / PRE-JOIN REQUEST
     */
    socket.on('join-room', async ({ meetingId, user }) => {
      if (!meetingId) return;

      currentMeetingId = meetingId;
      const meeting = await getMeetingConfig(meetingId);

      if (!meeting) {
        socket.emit('meeting-error', { message: 'Meeting room does not exist.' });
        return;
      }

      if (meeting.status === 'cancelled') {
        socket.emit('meeting-error', { message: 'This meeting was cancelled by the host.' });
        return;
      }

      const roomState = await getOrCreateRoomState(meetingId);
      const userId = user?.userId || user?.firebaseUid || socket.id;
      const authoritativeRole = getUserRole(userId, meeting, roomState);

      // Check Meeting Lock (only non-hosts are blocked)
      if (roomState.isLocked && authoritativeRole !== 'host') {
        socket.emit('meeting-locked-error', {
          message: 'This meeting is locked by the host. New participants cannot join.',
        });
        return;
      }

      // Check Waiting Room
      // If waiting room is enabled and user is NOT host or co-host, place in waiting queue
      if (roomState.waitingRoomEnabled && authoritativeRole === 'attendee') {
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
        logger.info(`User ${waitingEntry.user.name} placed in waiting room for meeting ${meetingId}`);

        socket.emit('waiting-room-status', {
          inWaitingRoom: true,
          message: 'Please wait, the meeting host will admit you shortly.',
        });

        broadcastWaitingList(meetingId);
        return;
      }

      // Directly Admit into Live Room
      await admitUserToLiveRoom(socket, meetingId, user, authoritativeRole, meeting, roomState);
    });

    /**
     * Helper to establish live participant session
     */
    const admitUserToLiveRoom = async (sock, meetingId, user, role, meeting, roomState) => {
      const roomKey = `meeting_${meetingId}`;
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
      };

      currentUserData = participantData;
      roomState.participants.set(sock.id, participantData);

      logger.info(`User ${participantData.name} (${role}) joined live room ${meetingId}. Total live: ${roomState.participants.size}`);

      // Notify joining socket of live state
      sock.emit('admitted-to-meeting', {
        yourSocketId: sock.id,
        role,
        isLocked: roomState.isLocked,
        waitingRoomEnabled: roomState.waitingRoomEnabled,
        screenShareAllowed: roomState.screenShareAllowed,
        participants: existingUsers,
      });

      // Broadcast user-joined to all other live attendees
      sock.to(roomKey).emit('user-joined', {
        socketId: sock.id,
        user: participantData,
      });

      // If host or co-host, provide initial waiting list
      if (role === 'host' || role === 'co-host') {
        const waitingList = Array.from(roomState.waitingParticipants.values());
        sock.emit('waiting-list-update', { waitingParticipants: waitingList });
      }
    };

    /**
     * 2. WAITING ROOM ACTIONS (HOST & CO-HOST ONLY)
     */
    socket.on('admit-participant', async ({ meetingId, targetSocketId }) => {
      const roomState = activeMeetingRooms.get(meetingId);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can admit participants.' });
        return;
      }

      const waitingEntry = roomState.waitingParticipants.get(targetSocketId);
      if (!waitingEntry) return;

      roomState.waitingParticipants.delete(targetSocketId);
      broadcastWaitingList(meetingId);

      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        const meeting = await getMeetingConfig(meetingId);
        await admitUserToLiveRoom(
          targetSocket,
          meetingId,
          waitingEntry.user,
          'attendee',
          meeting,
          roomState
        );
      }
    });

    socket.on('reject-participant', ({ meetingId, targetSocketId }) => {
      const roomState = activeMeetingRooms.get(meetingId);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can decline requests.' });
        return;
      }

      roomState.waitingParticipants.delete(targetSocketId);
      broadcastWaitingList(meetingId);

      io.to(targetSocketId).emit('rejected-from-meeting', {
        message: 'The meeting host has declined your request to join.',
      });
    });

    socket.on('admit-all', async ({ meetingId }) => {
      const roomState = activeMeetingRooms.get(meetingId);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can admit all.' });
        return;
      }

      const meeting = await getMeetingConfig(meetingId);
      const waitingEntries = Array.from(roomState.waitingParticipants.values());
      roomState.waitingParticipants.clear();
      broadcastWaitingList(meetingId);

      for (const entry of waitingEntries) {
        const targetSocket = io.sockets.sockets.get(entry.socketId);
        if (targetSocket) {
          await admitUserToLiveRoom(
            targetSocket,
            meetingId,
            entry.user,
            'attendee',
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
    socket.on('toggle-audio', ({ meetingId, audioEnabled }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (roomState && roomState.participants.has(socket.id)) {
        roomState.participants.get(socket.id).audioEnabled = audioEnabled;
      }
      socket.to(`meeting_${mid}`).emit('user-toggle-audio', {
        socketId: socket.id,
        audioEnabled,
      });
    });

    socket.on('toggle-video', ({ meetingId, videoEnabled }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (roomState && roomState.participants.has(socket.id)) {
        roomState.participants.get(socket.id).videoEnabled = videoEnabled;
      }
      socket.to(`meeting_${mid}`).emit('user-toggle-video', {
        socketId: socket.id,
        videoEnabled,
      });
    });

    socket.on('toggle-screen-share', ({ meetingId, isScreenSharing }) => {
      const mid = meetingId || currentMeetingId;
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
     * 5. RAISE HAND & LOWER HAND
     */
    socket.on('raise-hand', async ({ meetingId, isHandRaised }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      let participant = null;

      if (roomState && roomState.participants.has(socket.id)) {
        participant = roomState.participants.get(socket.id);
        participant.isHandRaised = isHandRaised;
      }

      const userName = participant?.name || 'Participant';

      io.in(`meeting_${mid}`).emit('user-raise-hand', {
        socketId: socket.id,
        isHandRaised,
        userName,
      });


    });

    socket.on('lower-participant-hand', ({ meetingId, targetSocketId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can lower hands.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.isHandRaised = false;
      }

      io.in(`meeting_${mid}`).emit('user-raise-hand', {
        socketId: targetSocketId,
        isHandRaised: false,
        loweredByHost: true,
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
            type: { $ne: 'private' },
          })
            .sort({ timestamp: 1 })
            .limit(100)
            .lean();
        } catch (e) {
          logger.error('Error fetching chat history from MongoDB:', e.message);
        }
      } else {
        history = inMemoryChatMessages.filter(
          (m) => m.meetingId === mid && m.type !== 'private'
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
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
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
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can mute all.' });
        return;
      }

      roomState.participants.forEach((p, sId) => {
        if (sId !== socket.id && p.role !== 'host') {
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
      if (!caller || (caller.role !== 'host' && caller.role !== 'co-host')) {
        socket.emit('moderation-error', { message: 'Only hosts or co-hosts can remove participants.' });
        return;
      }

      const target = roomState.participants.get(targetSocketId);
      if (target?.role === 'host') {
        socket.emit('moderation-error', { message: 'The host cannot be removed.' });
        return;
      }

      // Instruct target to disconnect
      io.to(targetSocketId).emit('force-disconnect', {
        message: 'You were removed from the meeting by the host.',
      });

      roomState.participants.delete(targetSocketId);
      io.in(`meeting_${mid}`).emit('user-left', { socketId: targetSocketId });
    });

    // Make Co-Host (HOST ONLY)
    socket.on('assign-co-host', async ({ meetingId, targetSocketId, targetUserId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || caller.role !== 'host') {
        socket.emit('moderation-error', { message: 'Only the meeting host can assign co-hosts.' });
        return;
      }

      roomState.coHosts.add(targetUserId);

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.role = 'co-host';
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
        newRole: 'co-host',
      });
    });

    // Remove Co-Host (HOST ONLY)
    socket.on('remove-co-host', async ({ meetingId, targetSocketId, targetUserId }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || caller.role !== 'host') {
        socket.emit('moderation-error', { message: 'Only the meeting host can remove co-hosts.' });
        return;
      }

      roomState.coHosts.delete(targetUserId);

      const target = roomState.participants.get(targetSocketId);
      if (target) {
        target.role = 'attendee';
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
        newRole: 'attendee',
      });
    });

    // Lock / Unlock Meeting (HOST ONLY)
    socket.on('lock-meeting', async ({ meetingId, isLocked }) => {
      const mid = meetingId || currentMeetingId;
      const roomState = activeMeetingRooms.get(mid);
      if (!roomState) return;

      const caller = roomState.participants.get(socket.id);
      if (!caller || caller.role !== 'host') {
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
      if (!caller || caller.role !== 'host') {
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
      if (!caller || caller.role !== 'host') {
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
    });

    /**
     * 9. LEAVE ROOM / DISCONNECT HANDLING
     */
    const handleLeaveRoom = async () => {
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

          logger.info(`Participant ${departingUser.name} (${socket.id}) left meeting ${currentMeetingId}. Remaining: ${roomState.participants.size}`);

          // Broadcast peer disconnection
          socket.to(roomKey).emit('user-left', { socketId: socket.id });
        }

        if (roomState.participants.size === 0 && roomState.waitingParticipants.size === 0) {
          activeMeetingRooms.delete(currentMeetingId);
        }
      }

      currentMeetingId = null;
      currentUserData = null;
    };

    socket.on('leave-room', handleLeaveRoom);

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id}`);
      handleLeaveRoom();
    });
  });
};

export const getActiveRoomsCount = () => activeMeetingRooms.size;
