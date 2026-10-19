import mongoose from 'mongoose';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import Invitation, { inMemoryInvitations } from '../models/Invitation.js';
import User, { inMemoryUsers } from '../models/User.js';
import { getDbStatus } from '../config/db.js';

/**
 * Generate 9-character meeting code: xxx-xxxx-xxx
 */
export const generateMeetingCode = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  const part = (len) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${part(3)}-${part(4)}-${part(3)}`;
};

/**
 * Generate unique meeting ID (for URL /meet/:meetingId)
 */
export const generateMeetingId = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const randomStr = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `meet-${randomStr}`;
};

/**
 * Create Instant Meeting
 */
export const createInstantMeeting = async (host, { title, description, settings = {} }) => {
  const meetingId = generateMeetingId();
  const meetingCode = generateMeetingCode();
  const meetingUrl = `/meet/${meetingId}`;
  const now = new Date();
  const endTime = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour default

  const meetingData = {
    meetingId,
    meetingCode,
    meetingUrl,
    title: title?.trim() || 'Instant Meeting',
    description: description?.trim() || '',
    host: {
      userId: host.firebaseUid,
      name: host.name,
      email: host.email,
      photo: host.profilePhoto || '',
    },
    hostId: host.firebaseUid,
    hostName: host.name,
    hostEmail: host.email,
    scheduledDate: now,
    startTime: now,
    endTime,
    durationMinutes: 60,
    passcode: '',
    status: 'ongoing',
    settings: {
      waitingRoom: Boolean(settings.waitingRoom),
      participantScreenShare: settings.participantScreenShare !== false,
      chatEnabled: settings.chatEnabled !== false,
      muteOnEntry: Boolean(settings.muteOnEntry),
    },
    participants: [
      {
        userId: host.firebaseUid,
        email: host.email,
        name: host.name,
        role: 'host',
        joinedAt: now,
      },
    ],
    createdAt: now,
  };

  const { connected } = getDbStatus();
  if (connected) {
    const meeting = await Meeting.create(meetingData);
    return meeting.toObject();
  }

  const memMeeting = {
    _id: 'm_' + Date.now(),
    ...meetingData,
  };
  inMemoryMeetings.push(memMeeting);
  return memMeeting;
};

/**
 * Schedule a Meeting
 */
export const scheduleMeetingRecord = async (
  host,
  {
    title,
    description,
    scheduledDate,
    startTime,
    endTime,
    passcode = '',
    durationMinutes = 45,
    settings = {},
    invitees = [],
  }
) => {
  const meetingId = generateMeetingId();
  const meetingCode = generateMeetingCode();
  const meetingUrl = `/meet/${meetingId}`;

  // Parse start and end time
  const start = startTime ? new Date(startTime) : new Date(scheduledDate || Date.now());
  let end = endTime ? new Date(endTime) : null;
  if (!end || isNaN(end.getTime())) {
    const durMs = (durationMinutes || 45) * 60 * 1000;
    end = new Date(start.getTime() + durMs);
  }

  const meetingData = {
    meetingId,
    meetingCode,
    meetingUrl,
    title: title?.trim() || 'Scheduled Meeting',
    description: description?.trim() || '',
    host: {
      userId: host.firebaseUid,
      name: host.name,
      email: host.email,
      photo: host.profilePhoto || '',
    },
    hostId: host.firebaseUid,
    hostName: host.name,
    hostEmail: host.email,
    scheduledDate: start,
    startTime: start,
    endTime: end,
    durationMinutes: Number(durationMinutes) || Math.max(15, Math.round((end - start) / 60000)),
    passcode: passcode?.trim() || '',
    status: 'upcoming',
    settings: {
      waitingRoom: Boolean(settings.waitingRoom),
      participantScreenShare: settings.participantScreenShare !== false,
      chatEnabled: settings.chatEnabled !== false,
      muteOnEntry: Boolean(settings.muteOnEntry),
    },
    participants: [
      {
        userId: host.firebaseUid,
        email: host.email,
        name: host.name,
        role: 'host',
        joinedAt: new Date(),
      },
    ],
    createdAt: new Date(),
  };

  const { connected } = getDbStatus();
  let createdMeeting = null;

  if (connected) {
    createdMeeting = (await Meeting.create(meetingData)).toObject();
  } else {
    createdMeeting = {
      _id: 'm_' + Date.now(),
      ...meetingData,
    };
    inMemoryMeetings.push(createdMeeting);
  }

  // Create invitations for invited participants
  if (Array.isArray(invitees) && invitees.length > 0) {
    await createInvitations(createdMeeting, invitees, host);
  }

  return createdMeeting;
};

/**
 * Create invitations in database
 */
export const createInvitations = async (meeting, invitees, sender) => {
  const { connected } = getDbStatus();

  for (const inv of invitees) {
    const recipientEmail = (typeof inv === 'string' ? inv : inv.email)?.trim().toLowerCase();
    const recipientName = typeof inv === 'object' && inv.name ? inv.name : recipientEmail.split('@')[0];
    const recipientUserId = typeof inv === 'object' && inv.firebaseUid ? inv.firebaseUid : '';

    if (!recipientEmail || recipientEmail === sender.email.toLowerCase()) continue;

    const invData = {
      meetingId: meeting._id,
      meetingIdString: meeting.meetingId,
      meetingTitle: meeting.title,
      meetingCode: meeting.meetingCode,
      meetingUrl: meeting.meetingUrl,
      sender: {
        userId: sender.firebaseUid,
        name: sender.name,
        email: sender.email,
        photo: sender.profilePhoto || '',
      },
      receiver: {
        userId: recipientUserId,
        name: recipientName,
        email: recipientEmail,
      },
      scheduledDate: meeting.scheduledDate || meeting.startTime,
      startTime: meeting.startTime,
      endTime: meeting.endTime,
      status: 'pending',
      createdAt: new Date(),
    };

    if (connected) {
      // Check if invitation already exists to prevent duplicate spam
      const existing = await Invitation.findOne({
        meetingId: meeting._id,
        'receiver.email': recipientEmail,
      });
      if (!existing) {
        await Invitation.create(invData);
      }
    } else {
      inMemoryInvitations.push({
        _id: 'inv_' + Date.now() + Math.random().toString(36).substring(2, 6),
        ...invData,
      });
    }
  }
};

/**
 * Get user meetings split by Today, Upcoming, and Recent
 */
export const getUserMeetings = async (userId, userEmail) => {
  const { connected } = getDbStatus();
  const now = new Date();

  // Start & end of today in local time
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (connected) {
    const filter = {
      $or: [
        { hostId: userId },
        { 'participants.userId': userId },
        { 'participants.email': userEmail?.toLowerCase() },
      ],
    };

    const all = await Meeting.find(filter).sort({ scheduledDate: -1 }).lean();

    // Today's meetings
    const today = all.filter((m) => {
      const d = new Date(m.scheduledDate);
      return d >= startOfToday && d <= endOfToday && m.status !== 'cancelled';
    });

    // Upcoming meetings (scheduled for the future, excluding cancelled)
    const upcoming = all
      .filter((m) => new Date(m.scheduledDate) >= now && m.status !== 'cancelled')
      .sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate));

    // Recent meetings (past date or marked completed)
    const recent = all
      .filter((m) => new Date(m.scheduledDate) < now || m.status === 'completed')
      .slice(0, 15);

    return { today, upcoming, recent, all };
  }

  // Fallback in-memory
  const userMeetings = inMemoryMeetings.filter(
    (m) =>
      m.hostId === userId ||
      m.participants?.some(
        (p) => p.userId === userId || p.email?.toLowerCase() === userEmail?.toLowerCase()
      )
  );

  const today = userMeetings.filter((m) => {
    const d = new Date(m.scheduledDate);
    return d >= startOfToday && d <= endOfToday && m.status !== 'cancelled';
  });

  const upcoming = userMeetings
    .filter((m) => new Date(m.scheduledDate) >= now && m.status !== 'cancelled')
    .sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate));

  const recent = userMeetings
    .filter((m) => new Date(m.scheduledDate) < now || m.status === 'completed')
    .sort((a, b) => new Date(b.scheduledDate) - new Date(a.scheduledDate))
    .slice(0, 15);

  return { today, upcoming, recent, all: userMeetings };
};

/**
 * Get meeting details by meetingId or meetingCode
 */
export const getMeetingByIdOrCode = async (identifier) => {
  const { connected } = getDbStatus();

  if (connected) {
    const query = [
      { meetingId: identifier },
      { meetingCode: identifier.toLowerCase() },
    ];

    if (mongoose.Types.ObjectId.isValid(identifier)) {
      query.push({ _id: identifier });
    }

    const meeting = await Meeting.findOne({ $or: query }).lean();
    return meeting;
  }

  return (
    inMemoryMeetings.find(
      (m) =>
        m.meetingId === identifier ||
        m.meetingCode === identifier.toLowerCase() ||
        m._id === identifier
    ) || null
  );
};

/**
 * Update Meeting Settings (ONLY HOST)
 */
export const updateMeetingRecord = async (meetingIdOrCode, hostUid, updatePayload) => {
  const { connected } = getDbStatus();
  const meeting = await getMeetingByIdOrCode(meetingIdOrCode);

  if (!meeting) {
    const error = new Error('Meeting not found');
    error.statusCode = 404;
    throw error;
  }

  if (meeting.hostId !== hostUid) {
    const error = new Error('Unauthorized: Only the meeting host can edit meeting settings');
    error.statusCode = 403;
    throw error;
  }

  const { title, description, scheduledDate, startTime, endTime, durationMinutes, passcode, settings } = updatePayload;

  const updates = {};
  if (title) updates.title = title.trim();
  if (description !== undefined) updates.description = description.trim();
  if (scheduledDate) updates.scheduledDate = new Date(scheduledDate);
  if (startTime) updates.startTime = new Date(startTime);
  if (endTime) updates.endTime = new Date(endTime);
  if (durationMinutes) updates.durationMinutes = Number(durationMinutes);
  if (passcode !== undefined) updates.passcode = passcode.trim();
  if (settings) {
    updates.settings = {
      ...meeting.settings,
      ...settings,
    };
  }

  if (connected) {
    const updated = await Meeting.findByIdAndUpdate(meeting._id, { $set: updates }, { new: true }).lean();
    return updated;
  }

  const memIdx = inMemoryMeetings.findIndex(
    (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
  );
  if (memIdx !== -1) {
    inMemoryMeetings[memIdx] = {
      ...inMemoryMeetings[memIdx],
      ...updates,
    };
    return inMemoryMeetings[memIdx];
  }

  return meeting;
};

/**
 * Cancel Meeting (ONLY HOST)
 */
export const cancelMeetingRecord = async (meetingIdOrCode, hostUid) => {
  const { connected } = getDbStatus();
  const meeting = await getMeetingByIdOrCode(meetingIdOrCode);

  if (!meeting) {
    const error = new Error('Meeting not found');
    error.statusCode = 404;
    throw error;
  }

  if (meeting.hostId !== hostUid) {
    const error = new Error('Unauthorized: Only the meeting host can cancel this meeting');
    error.statusCode = 403;
    throw error;
  }

  if (connected) {
    const cancelled = await Meeting.findByIdAndUpdate(
      meeting._id,
      { $set: { status: 'cancelled' } },
      { new: true }
    ).lean();
    return cancelled;
  }

  const memIdx = inMemoryMeetings.findIndex(
    (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
  );
  if (memIdx !== -1) {
    inMemoryMeetings[memIdx].status = 'cancelled';
    return inMemoryMeetings[memIdx];
  }

  meeting.status = 'cancelled';
  return meeting;
};

/**
 * Get Invitations for User (grouped by status)
 */
export const getUserInvitationsCategorized = async (userEmail, userId) => {
  const { connected } = getDbStatus();
  const email = userEmail?.toLowerCase();

  let allInvites = [];

  if (connected) {
    allInvites = await Invitation.find({
      $or: [{ 'receiver.email': email }, { 'receiver.userId': userId }],
    })
      .sort({ createdAt: -1 })
      .lean();
  } else {
    allInvites = inMemoryInvitations.filter(
      (inv) =>
        inv.receiver?.email?.toLowerCase() === email ||
        inv.receiver?.userId === userId ||
        inv.recipientEmail?.toLowerCase() === email
    );
  }

  // Categorize
  const pending = allInvites.filter((i) => i.status === 'pending');
  const accepted = allInvites.filter((i) => i.status === 'accepted');
  const declined = allInvites.filter((i) => i.status === 'declined');

  return {
    all: allInvites,
    pending,
    accepted,
    declined,
    unreadCount: pending.length,
  };
};

/**
 * Respond to Invitation
 */
export const respondToInvitation = async (invitationId, status, user) => {
  const { connected } = getDbStatus();
  const email = user.email.toLowerCase();

  let invitation = null;

  if (connected) {
    invitation = await Invitation.findOne({
      _id: invitationId,
      $or: [{ 'receiver.email': email }, { 'receiver.userId': user.firebaseUid }],
    });

    if (!invitation) {
      const error = new Error('Invitation not found or unauthorized');
      error.statusCode = 404;
      throw error;
    }

    invitation.status = status;
    await invitation.save();

    // If accepted, add user to meeting participants
    if (status === 'accepted' && invitation.meetingId) {
      await Meeting.findByIdAndUpdate(invitation.meetingId, {
        $addToSet: {
          participants: {
            userId: user.firebaseUid,
            email: user.email,
            name: user.name,
            role: 'attendee',
            joinedAt: new Date(),
          },
        },
      });
    }

    return invitation.toObject();
  }

  // Fallback in-memory
  const memInv = inMemoryInvitations.find(
    (i) =>
      (i._id === invitationId || i.id === invitationId) &&
      (i.receiver?.email?.toLowerCase() === email || i.receiver?.userId === user.firebaseUid)
  );

  if (!memInv) {
    const error = new Error('Invitation not found or unauthorized');
    error.statusCode = 404;
    throw error;
  }

  memInv.status = status;
  return memInv;
};
