import mongoose from 'mongoose';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import Invitation, { inMemoryInvitations } from '../models/Invitation.js';
import User, { inMemoryUsers } from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { createNotification, emitCalendarUpdate } from './notificationService.js';
import {
  sendMeetingInvitationsEmail,
  sendMeetingCancellationEmail,
  sendMeetingUpdateEmail,
  getMeetingEmailLogs,
} from './emailService.js';
import {
  generateRecurrenceOccurrences,
  normalizeRecurrenceRule,
  formatRecurrenceSummary,
  checkOccurrencesConflicts,
} from '../utils/recurrenceUtils.js';

let liveMeetingChecker = null;

/**
 * Register live presence checker provider from socket signaling
 */
export const setLiveMeetingChecker = (checker) => {
  liveMeetingChecker = checker;
};

export const getLiveMeetingChecker = () => liveMeetingChecker;

/**
 * Generate 6-digit numeric meeting code (e.g. 583921)
 */
export const generateMeetingCode = () => {
  const num = Math.floor(100000 + Math.random() * 900000);
  return num.toString();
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
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    meetingProvider: 'builtin',
    scheduledDate: now,
    startTime: now,
    endTime,
    startDateTime: now,
    endDateTime: endTime,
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
    timeZone = 'UTC',
    meetingProvider = 'builtin',
    externalMeetingUrl = '',
    sendReminders = true,
    reminderMinutesBefore = 10,
    reminders = null,
    settings = {},
    invitees = [],
    privacy = 'default',
    eventType = 'meeting',
    color = null,
    recurrence = null,
    recurrenceRule = null,
    skipConflicts = false,
    // Type-specific attributes
    goalStatus = 'not_started',
    progress = 0,
    goalCategory = '',
    taskStatus = 'pending',
    priority = 'medium',
    dueDate = null,
    location = '',
    hasVideoMeeting = false,
    availabilityStatus = 'busy',
    isPrivate = true,
  }
) => {
  // Parse start and end time
  const start = startTime ? new Date(startTime) : new Date(scheduledDate || Date.now());
  if (isNaN(start.getTime())) {
    const error = new Error('Invalid meeting start date or time.');
    error.statusCode = 400;
    throw error;
  }

  const now = Date.now();
  // Reject past dates and past times (60s grace buffer for network transit)
  if (start.getTime() < now - 60000) {
    const error = new Error('You cannot schedule a meeting in the past. Please select a future date and time.');
    error.statusCode = 400;
    throw error;
  }

  const durMins = Number(durationMinutes) || Math.max(15, endTime ? Math.round((new Date(endTime) - start) / 60000) : 45);
  let end = endTime ? new Date(endTime) : null;
  if (!end || isNaN(end.getTime())) {
    end = new Date(start.getTime() + durMins * 60000);
  }

  if (end <= start) {
    const error = new Error('Meeting end time must be after start time.');
    error.statusCode = 400;
    throw error;
  }

  // Check recurrence specification
  const effectiveRecurrence = recurrence || recurrenceRule;
  const normalizedRule = normalizeRecurrenceRule(effectiveRecurrence, start);
  const isRecurring = normalizedRule.pattern !== 'none';

  // Generate occurrences
  const rawOccurrences = generateRecurrenceOccurrences({
    startDate: start,
    startTime: start,
    endTime: end,
    durationMinutes: durMins,
    recurrence: normalizedRule,
  });

  // Verify all generated occurrences are in the future
  for (const occ of rawOccurrences) {
    if (occ.start.getTime() < now - 60000) {
      const error = new Error('You cannot schedule a meeting in the past. Please select a future date and time.');
      error.statusCode = 400;
      throw error;
    }
  }

  const { connected } = getDbStatus();

  // Conflict checking against existing meetings for host
  let existingMeetings = [];
  if (connected) {
    existingMeetings = await Meeting.find({
      $or: [{ hostId: host.firebaseUid }, { 'participants.userId': host.firebaseUid }],
      status: { $ne: 'cancelled' },
    }).lean();
  } else {
    existingMeetings = inMemoryMeetings.filter(
      (m) =>
        (m.hostId === host.firebaseUid || m.participants?.some((p) => p.userId === host.firebaseUid)) &&
        m.status !== 'cancelled'
    );
  }

  const conflictCheck = checkOccurrencesConflicts(rawOccurrences, existingMeetings);

  let finalOccurrences = rawOccurrences;
  if (conflictCheck.hasConflicts) {
    if (!skipConflicts) {
      const conflictDates = conflictCheck.conflicts.map((c) => `${c.date} (${c.time})`).join(', ');
      const error = new Error(`Scheduling conflict detected on: ${conflictDates}. Please review and adjust.`);
      error.statusCode = 409;
      error.conflicts = conflictCheck.conflicts;
      error.conflictsCount = conflictCheck.conflictsCount;
      throw error;
    } else {
      const conflictingIdxSet = new Set(conflictCheck.conflicts.map((c) => c.occurrenceIndex));
      finalOccurrences = rawOccurrences.filter((occ) => !conflictingIdxSet.has(occ.occurrenceIndex));
      if (finalOccurrences.length === 0) {
        const error = new Error('All occurrences conflict with existing bookings. Please select different times.');
        error.statusCode = 409;
        error.conflicts = conflictCheck.conflicts;
        throw error;
      }
    }
  }

  // Build initial participants list (host + invited participants)
  const initialParticipants = [
    {
      userId: host.firebaseUid,
      email: host.email,
      name: host.name,
      role: 'host',
      invitationStatus: 'accepted',
      status: 'pending',
      joinedAt: null,
    },
  ];

  const seenEmails = new Set([(host.email || '').toLowerCase().trim()]);
  const seenUids = new Set([(host.firebaseUid || host.userId || '').trim()].filter(Boolean));

  if (Array.isArray(invitees)) {
    invitees.forEach((inv) => {
      const email = (typeof inv === 'string' ? inv : inv.email)?.trim().toLowerCase();
      const name = typeof inv === 'object' && inv.name ? inv.name : (email ? email.split('@')[0] : 'Guest');
      const uid = typeof inv === 'object' && (inv.firebaseUid || inv.userId) ? (inv.firebaseUid || inv.userId) : '';

      if (email && !seenEmails.has(email) && (!uid || !seenUids.has(uid))) {
        seenEmails.add(email);
        if (uid) seenUids.add(uid);
        initialParticipants.push({
          userId: uid,
          email,
          name,
          role: 'attendee',
          invitationStatus: 'sent',
          reminderStatus: 'pending',
          status: 'pending',
          joinedAt: null,
          createdAt: new Date(),
        });
      }
    });
  }

  const seriesId = isRecurring
    ? `series_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`
    : null;

  const isOnlineMeeting = eventType === 'meeting' || (eventType === 'event' && Boolean(hasVideoMeeting));
  const rootMeetingId = generateMeetingId();
  const rootMeetingCode = generateMeetingCode();
  const rootMeetingUrl = isOnlineMeeting ? `/meet/${rootMeetingId}` : '';

  const defaultTypeColors = {
    meeting: '#0284c7',
    goal: '#10b981',
    task: '#6366f1',
    event: '#f59e0b',
    focus: '#8b5cf6',
    booking: '#0284c7',
  };
  const effectiveColor = color || defaultTypeColors[eventType] || '#0284c7';

  // Compute multi-reminder configuration
  const effectiveSendReminders = sendReminders !== false;
  let effectiveReminders = [];
  if (Array.isArray(reminders) && reminders.length > 0) {
    effectiveReminders = reminders.map((r) => ({
      minutesBefore: Number(r.minutesBefore ?? r.value ?? 10),
      unit: r.unit || 'minute',
      value: Number(r.value ?? r.minutesBefore ?? 10),
      sent: false,
      sentAt: null,
    }));
  } else if (effectiveSendReminders) {
    const mins = Number(reminderMinutesBefore) || 10;
    effectiveReminders = [{ minutesBefore: mins, unit: 'minute', value: mins, sent: false, sentAt: null }];
  }

  const createdDocs = [];

  for (let i = 0; i < finalOccurrences.length; i++) {
    const occ = finalOccurrences[i];
    const occStart = occ.start;
    const occEnd = occ.end;

    // First occurrence keeps root meetingId/code; subsequent occurrences receive their own unique IDs while linking to series
    const occMeetingId = i === 0 ? rootMeetingId : generateMeetingId();
    const occMeetingCode = i === 0 ? rootMeetingCode : generateMeetingCode();
    const occMeetingUrl = isOnlineMeeting ? `/meet/${occMeetingId}` : '';

    const docData = {
      meetingId: occMeetingId,
      meetingCode: occMeetingCode,
      meetingUrl: occMeetingUrl,
      title: title?.trim() || (eventType === 'goal' ? 'Personal Goal' : eventType === 'task' ? 'New Task' : 'Scheduled Item'),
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
      timeZone: timeZone || 'UTC',
      meetingProvider: isOnlineMeeting ? (meetingProvider || 'builtin') : 'none',
      externalMeetingUrl: isOnlineMeeting ? (externalMeetingUrl?.trim() || '') : '',
      sendReminders: effectiveSendReminders,
      reminderMinutesBefore: effectiveReminders[0]?.minutesBefore || 10,
      reminders: effectiveReminders,
      reminderSent: false,
      scheduledDate: occStart,
      startTime: occStart,
      endTime: occEnd,
      startDateTime: occStart,
      endDateTime: occEnd,
      durationMinutes: durMins,
      passcode: passcode?.trim() || '',
      status: 'upcoming',
      privacy: eventType === 'focus' ? 'busy_only' : (privacy || 'default'),
      eventType: eventType || 'meeting',
      // Goal
      goalStatus: goalStatus || 'not_started',
      progress: typeof progress === 'number' ? progress : 0,
      goalCategory: goalCategory?.trim() || '',
      // Task
      taskStatus: taskStatus || 'pending',
      priority: priority || 'medium',
      dueDate: dueDate ? new Date(dueDate) : occEnd,
      completedAt: taskStatus === 'completed' ? new Date() : null,
      // Event
      location: location?.trim() || '',
      hasVideoMeeting: Boolean(hasVideoMeeting),
      // Focus
      availabilityStatus: eventType === 'focus' ? (availabilityStatus || 'busy') : (availabilityStatus || 'busy'),
      isPrivate: eventType === 'focus' ? (isPrivate !== false) : false,
      color: effectiveColor,
      isRecurring,
      seriesId,
      seriesMeetingId: rootMeetingId,
      seriesMeetingCode: rootMeetingCode,
      recurrenceRule: isRecurring ? normalizedRule : { pattern: 'none' },
      occurrenceIndex: i,
      totalOccurrences: finalOccurrences.length,
      isException: false,
      settings: {
        waitingRoom: Boolean(settings.waitingRoom),
        participantScreenShare: settings.participantScreenShare !== false,
        chatEnabled: settings.chatEnabled !== false,
        muteOnEntry: Boolean(settings.muteOnEntry),
      },
      participants: initialParticipants,
      createdAt: new Date(),
    };

    if (connected) {
      const created = (await Meeting.create(docData)).toObject();
      createdDocs.push(created);
    } else {
      const memDoc = {
        _id: 'm_' + Date.now() + '_' + i,
        ...docData,
      };
      inMemoryMeetings.push(memDoc);
      createdDocs.push(memDoc);
    }
  }

  const primaryMeeting = createdDocs[0];

  // Send single invitation batch for the series (only for online meetings with invitees)
  let emailDeliveryStats = { total: 0, sent: 0, failed: 0, details: [] };
  if (isOnlineMeeting && Array.isArray(invitees) && invitees.length > 0) {
    await createInvitations(primaryMeeting, invitees, host);
    try {
      emailDeliveryStats = await sendMeetingInvitationsEmail(primaryMeeting, invitees, host);
    } catch (err) {
      console.error('[MeetingService] Email delivery error:', err);
    }
  }

  // Dispatch in-app meeting invitation notifications to invitees
  if (Array.isArray(invitees) && invitees.length > 0) {
    const inviteTimeStr = primaryMeeting.startTime
      ? new Date(primaryMeeting.startTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
      : '';
    for (const p of initialParticipants) {
      if (p.userId && p.userId !== host.firebaseUid) {
        createNotification({
          userId: p.userId,
          userEmail: p.email,
          type: 'meeting_invitation',
          title: 'Meeting Invitation',
          message: `“${host.name} invited you to join ‘${primaryMeeting.title}’.”`,
          itemType: primaryMeeting.eventType || 'meeting',
          itemId: primaryMeeting.meetingId,
          itemDate: primaryMeeting.startTime,
          itemTimeStr: inviteTimeStr,
          meetingId: primaryMeeting.meetingId,
          meetingTitle: primaryMeeting.title,
          actor: {
            userId: host.firebaseUid,
            name: host.name,
            email: host.email,
            photo: host.profilePhoto || '',
          },
        }).catch((err) => console.warn('[MeetingService] Invitation notification notice:', err.message));
      }
    }
  }

  emitCalendarUpdate({
    type: 'created',
    meetingId: primaryMeeting.meetingId,
    meeting: primaryMeeting,
    seriesId,
    occurrencesCount: createdDocs.length,
  });

  return {
    ...primaryMeeting,
    seriesId,
    occurrencesCount: createdDocs.length,
    occurrences: createdDocs,
    emailDelivery: emailDeliveryStats,
  };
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

    // Trigger notification to invitee
    await createNotification({
      userId: recipientUserId,
      userEmail: recipientEmail,
      type: 'invitation_received',
      title: 'Meeting Invitation Received',
      message: `${sender.name} invited you to "${meeting.title}".`,
      meetingId: meeting.meetingId || meeting._id,
      meetingTitle: meeting.title,
      actor: {
        userId: sender.firebaseUid,
        name: sender.name,
        email: sender.email,
        photo: sender.profilePhoto || '',
      },
      metadata: { meetingCode: meeting.meetingCode, scheduledDate: meeting.scheduledDate },
    });
  }
};

/**
 * Get user meetings split by Today, Upcoming, and Recent
 */
export const getUserMeetings = async (userId, userEmail) => {
  const { connected } = getDbStatus();
  const now = new Date();
  const normEmail = userEmail ? userEmail.trim().toLowerCase() : '';

  // Start & end of today in local time
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  // Helper to determine if a meeting was missed by the current user
  const evaluateIsMissed = (m, acceptedIds) => {
    const isHost =
      m.hostId === userId ||
      m.host?.userId === userId ||
      (normEmail &&
        (m.hostEmail?.toLowerCase() === normEmail || m.host?.email?.toLowerCase() === normEmail));
    if (isHost || m.status === 'cancelled') return false;

    const mIdStr = String(m._id || '');
    const mCodeStr = String(m.meetingCode || '');
    const mCanonicalId = String(m.meetingId || '');

    const hasAcceptedInvite =
      (mIdStr && acceptedIds.has(mIdStr)) ||
      (mCodeStr && acceptedIds.has(mCodeStr)) ||
      (mCanonicalId && acceptedIds.has(mCanonicalId));

    const participant = Array.isArray(m.participants)
      ? m.participants.find(
          (p) =>
            (userId && p.userId === userId) ||
            (normEmail && p.email?.toLowerCase().trim() === normEmail)
        )
      : null;

    const isAccepted = hasAcceptedInvite || participant?.invitationStatus === 'accepted';
    if (!isAccepted) return false;

    // Check if user ever joined
    const hasJoined = Boolean(
      participant?.joinedAt ||
      participant?.sessionId ||
      participant?.leftAt
    );
    if (hasJoined) return false;

    // Invitation accepted, but user never joined and meeting has concluded or elapsed
    const mStart = new Date(m.startTime || m.startDateTime || m.scheduledDate).getTime();
    const mEnd = new Date(
      m.endTime || m.endDateTime || mStart + (Number(m.durationMinutes) || 45) * 60000
    ).getTime();
    const isPast = mEnd < now.getTime() || m.status === 'completed';

    return isPast;
  };

  if (connected) {
    // 1. Fetch user's accepted invitations to catch meetings where invitation was accepted
    const acceptedMeetingIds = new Set();
    try {
      const acceptedInvites = await Invitation.find({
        $or: [
          { 'receiver.userId': userId },
          ...(normEmail ? [{ 'receiver.email': normEmail }] : []),
        ],
        status: 'accepted',
      }).lean();

      acceptedInvites.forEach((inv) => {
        if (inv.meetingId) acceptedMeetingIds.add(String(inv.meetingId));
        if (inv.meetingIdString) acceptedMeetingIds.add(String(inv.meetingIdString));
        if (inv.meetingCode) acceptedMeetingIds.add(String(inv.meetingCode));
      });
    } catch (invErr) {
      console.warn('[MeetingService] Error fetching accepted invitations for missed meetings:', invErr.message);
    }

    const filter = {
      $or: [
        { hostId: userId },
        { 'participants.userId': userId },
        ...(normEmail ? [{ 'participants.email': normEmail }] : []),
        ...(acceptedMeetingIds.size > 0
          ? [
              { _id: { $in: Array.from(acceptedMeetingIds).filter((id) => mongoose.isValidObjectId(id)) } },
              { meetingId: { $in: Array.from(acceptedMeetingIds) } },
              { meetingCode: { $in: Array.from(acceptedMeetingIds) } },
            ]
          : []),
      ],
    };

    const all = await Meeting.find(filter).sort({ scheduledDate: -1 }).lean();

    // Reconcile and auto-expire stale ongoing meetings with 0 live participants
    const liveChecker = getLiveMeetingChecker();
    if (liveChecker) {
      for (const m of all) {
        if (m.status === 'ongoing') {
          const canonicalId = m.meetingId || m.meetingCode;
          const liveCount = liveChecker.getLiveCount(canonicalId);
          const startedAt = new Date(m.startTime || m.createdAt || m.scheduledDate).getTime();
          if (liveCount === 0 && now.getTime() - startedAt > 35000) {
            m.status = 'completed';
            m.endTime = now;
            autoCloseMeetingIfEmpty(canonicalId).catch(() => {});
          }
        }
      }
    }

    // Tag each meeting with isMissed
    all.forEach((m) => {
      m.isMissed = evaluateIsMissed(m, acceptedMeetingIds);
    });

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

    // Missed meetings
    const missed = all.filter((m) => m.isMissed);

    return { today, upcoming, recent, missed, all };
  }

  // Fallback in-memory
  const acceptedMeetingIdsMem = new Set();
  inMemoryInvitations
    .filter(
      (i) =>
        (i.receiver?.userId === userId || (normEmail && i.receiver?.email?.toLowerCase() === normEmail)) &&
        i.status === 'accepted'
    )
    .forEach((inv) => {
      if (inv.meetingId) acceptedMeetingIdsMem.add(String(inv.meetingId));
      if (inv.meetingIdString) acceptedMeetingIdsMem.add(String(inv.meetingIdString));
      if (inv.meetingCode) acceptedMeetingIdsMem.add(String(inv.meetingCode));
    });

  const userMeetings = inMemoryMeetings.filter(
    (m) =>
      m.hostId === userId ||
      m.participants?.some(
        (p) => p.userId === userId || p.email?.toLowerCase() === normEmail
      ) ||
      acceptedMeetingIdsMem.has(String(m._id)) ||
      acceptedMeetingIdsMem.has(String(m.meetingId)) ||
      acceptedMeetingIdsMem.has(String(m.meetingCode))
  );

  const liveCheckerMem = getLiveMeetingChecker();
  if (liveCheckerMem) {
    for (const m of userMeetings) {
      if (m.status === 'ongoing') {
        const canonicalId = m.meetingId || m.meetingCode;
        const liveCount = liveCheckerMem.getLiveCount(canonicalId);
        const startedAt = new Date(m.startTime || m.createdAt || m.scheduledDate).getTime();
        if (liveCount === 0 && now.getTime() - startedAt > 35000) {
          m.status = 'completed';
          m.endTime = now;
          autoCloseMeetingIfEmpty(canonicalId).catch(() => {});
        }
      }
    }
  }

  userMeetings.forEach((m) => {
    m.isMissed = evaluateIsMissed(m, acceptedMeetingIdsMem);
  });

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

  const missed = userMeetings.filter((m) => m.isMissed);

  return { today, upcoming, recent, missed, all: userMeetings };
};

/**
 * Get meeting details by meetingId or meetingCode
 */
export const getMeetingByIdOrCode = async (identifier) => {
  if (!identifier) return null;
  const raw = String(identifier).trim();
  const normalized = raw.toLowerCase().replace(/[\s-]/g, '');
  const { connected } = getDbStatus();

  if (connected) {
    const query = [
      { meetingId: raw },
      { meetingCode: raw.toLowerCase() },
      { meetingCode: normalized },
      { seriesMeetingCode: raw.toLowerCase() },
      { seriesMeetingCode: normalized },
      { seriesMeetingId: raw },
      { seriesId: raw },
    ];

    if (mongoose.Types.ObjectId.isValid(raw)) {
      query.push({ _id: raw });
    }

    const meeting = await Meeting.findOne({ $or: query }).lean();
    if (meeting) {
      if (meeting.status === 'ongoing') {
        const liveChecker = getLiveMeetingChecker();
        if (liveChecker) {
          const canonicalId = meeting.meetingId || meeting.meetingCode;
          const liveCount = liveChecker.getLiveCount(canonicalId);
          const startedAt = new Date(meeting.startTime || meeting.createdAt || meeting.scheduledDate).getTime();
          if (liveCount === 0 && Date.now() - startedAt > 35000) {
            meeting.status = 'completed';
            meeting.endTime = new Date();
            autoCloseMeetingIfEmpty(canonicalId).catch(() => {});
          }
        }
      }
      return meeting;
    }
  }

  const inMem = inMemoryMeetings.find(
    (m) =>
      m.meetingId === raw ||
      m.meetingCode?.toLowerCase() === raw.toLowerCase() ||
      m.meetingCode?.replace(/[\s-]/g, '') === normalized ||
      m.seriesMeetingCode?.toLowerCase() === raw.toLowerCase() ||
      m.seriesMeetingCode?.replace(/[\s-]/g, '') === normalized ||
      m.seriesMeetingId === raw ||
      m.seriesId === raw ||
      m._id === raw
  );
  if (inMem) {
    if (inMem.status === 'ongoing') {
      const liveChecker = getLiveMeetingChecker();
      if (liveChecker) {
        const canonicalId = inMem.meetingId || inMem.meetingCode;
        const liveCount = liveChecker.getLiveCount(canonicalId);
        const startedAt = new Date(inMem.startTime || inMem.createdAt || inMem.scheduledDate).getTime();
        if (liveCount === 0 && Date.now() - startedAt > 35000) {
          inMem.status = 'completed';
          inMem.endTime = new Date();
          autoCloseMeetingIfEmpty(canonicalId).catch(() => {});
        }
      }
    }
    return inMem;
  }

  // Auto-provision ad-hoc room so friends joining with any code or link always connect
  const now = new Date();
  const is6Digit = /^\d{6}$/.test(normalized);
  const adHocMeeting = {
    _id: 'm_' + Date.now(),
    meetingId: is6Digit ? `meet-${normalized}` : (raw.startsWith('meet-') ? raw : `meet-${normalized}`),
    meetingCode: is6Digit ? normalized : normalized.substring(0, 6),
    meetingUrl: `/meet/${raw}`,
    title: `Instant Call (${raw})`,
    description: 'Direct room session',
    host: {
      userId: 'host',
      name: 'Host',
      email: '',
      photo: '',
    },
    hostId: '',
    hostName: 'Host',
    hostEmail: '',
    timeZone: 'UTC',
    meetingProvider: 'builtin',
    scheduledDate: now,
    startTime: now,
    endTime: new Date(now.getTime() + 60 * 60 * 1000),
    durationMinutes: 60,
    passcode: '',
    status: 'ongoing',
    settings: {
      waitingRoom: false,
      participantScreenShare: true,
      chatEnabled: true,
      muteOnEntry: false,
    },
    participants: [],
    createdAt: now,
  };

  inMemoryMeetings.push(adHocMeeting);
  return adHocMeeting;
};

/**
 * Update Meeting Settings (ONLY HOST)
 * Supports scope: 'this' | 'following' | 'all'
 */
export const updateMeetingRecord = async (meetingIdOrCode, hostUid, updatePayload, options = {}) => {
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

  const scope = options.scope || updatePayload.scope || 'this';
  const {
    title,
    description,
    scheduledDate,
    startTime,
    endTime,
    durationMinutes,
    passcode,
    settings,
    status,
    color,
    eventType,
    goalStatus,
    progress,
    goalCategory,
    taskStatus,
    priority,
    dueDate,
    location,
    hasVideoMeeting,
    availabilityStatus,
    isPrivate,
    reminders,
    reminderMinutesBefore,
  } = updatePayload;

  const updates = {};
  if (title) updates.title = title.trim();
  if (status) updates.status = status;
  if (color) updates.color = color;
  if (description !== undefined) updates.description = description.trim();
  if (scheduledDate) updates.scheduledDate = new Date(scheduledDate);
  if (startTime) updates.startTime = new Date(startTime);
  if (endTime) updates.endTime = new Date(endTime);

  // Reminders configuration
  if (Array.isArray(reminders)) {
    updates.reminders = reminders.map((r) => ({
      minutesBefore: Number(r.minutesBefore) || 0,
      unit: r.unit || 'minute',
      value: Number(r.value) || Number(r.minutesBefore) || 0,
      sent: false,
      sentAt: null,
    }));
    if (updates.reminders.length > 0) {
      updates.reminderMinutesBefore = updates.reminders[0].minutesBefore;
    }
    updates.reminderSent = false;
  } else if (reminderMinutesBefore !== undefined) {
    updates.reminderMinutesBefore = Number(reminderMinutesBefore);
    updates.reminders = [
      {
        minutesBefore: Number(reminderMinutesBefore),
        unit: 'minute',
        value: Number(reminderMinutesBefore),
        sent: false,
        sentAt: null,
      },
    ];
    updates.reminderSent = false;
  }

  // If time changed and reminders weren't explicitly provided, reset existing reminders so they fire at new time
  if (updates.startTime || updates.scheduledDate || updates.dueDate) {
    updates.reminderSent = false;
    if (!updates.reminders && Array.isArray(meeting.reminders) && meeting.reminders.length > 0) {
      updates.reminders = meeting.reminders.map((r) => ({
        minutesBefore: r.minutesBefore,
        unit: r.unit || 'minute',
        value: r.value !== undefined ? r.value : r.minutesBefore,
        sent: false,
        sentAt: null,
      }));
    }
  }

  // Type-specific updates
  if (eventType !== undefined) updates.eventType = eventType;
  if (goalStatus !== undefined) updates.goalStatus = goalStatus;
  if (progress !== undefined) updates.progress = Number(progress);
  if (goalCategory !== undefined) updates.goalCategory = goalCategory?.trim();
  if (taskStatus !== undefined) {
    updates.taskStatus = taskStatus;
    if (taskStatus === 'completed') {
      updates.completedAt = new Date();
    } else {
      updates.completedAt = null;
    }
  }
  if (priority !== undefined) updates.priority = priority;
  if (dueDate !== undefined) updates.dueDate = dueDate ? new Date(dueDate) : null;
  if (location !== undefined) updates.location = location?.trim();
  if (hasVideoMeeting !== undefined) updates.hasVideoMeeting = Boolean(hasVideoMeeting);
  if (availabilityStatus !== undefined) updates.availabilityStatus = availabilityStatus;
  if (isPrivate !== undefined) updates.isPrivate = Boolean(isPrivate);

  // Requirement: When editing an old meeting, require its new start time to be in the future
  const newStart = updates.startTime || updates.scheduledDate;
  if (newStart) {
    if (isNaN(newStart.getTime())) {
      const error = new Error('Invalid meeting start date or time.');
      error.statusCode = 400;
      throw error;
    }
    const now = Date.now();
    if (newStart.getTime() < now - 60000) {
      const error = new Error('You cannot schedule a meeting in the past. Please select a future date and time.');
      error.statusCode = 400;
      throw error;
    }
  }

  if (updates.startTime && updates.endTime && updates.endTime <= updates.startTime) {
    const error = new Error('Meeting end time must be after start time.');
    error.statusCode = 400;
    throw error;
  }

  if (durationMinutes) updates.durationMinutes = Number(durationMinutes);
  if (passcode !== undefined) updates.passcode = passcode.trim();
  if (settings) {
    updates.settings = {
      ...meeting.settings,
      ...settings,
    };
  }

  const meetingStartTime = new Date(meeting.startTime || meeting.scheduledDate);
  const isRecurring = Boolean(meeting.isRecurring || meeting.seriesId);

  // Handle scope for recurring meetings
  if (isRecurring && meeting.seriesId && scope !== 'this') {
    const timeShiftMs = (updates.startTime || updates.scheduledDate)
      ? new Date(updates.startTime || updates.scheduledDate).getTime() - meetingStartTime.getTime()
      : 0;

    const baseFilter = { seriesId: meeting.seriesId };
    if (scope === 'following') {
      baseFilter.startTime = { $gte: meetingStartTime };
    } else if (scope === 'all') {
      baseFilter.startTime = { $gte: new Date(Date.now() - 60000) }; // all future occurrences, preserving history
    }

    if (connected) {
      const seriesDocs = await Meeting.find(baseFilter);
      for (const doc of seriesDocs) {
        const docUpdates = { ...updates };
        if (timeShiftMs !== 0) {
          const shiftedStart = new Date(new Date(doc.startTime).getTime() + timeShiftMs);
          const dur = docUpdates.durationMinutes || doc.durationMinutes || 45;
          docUpdates.startTime = shiftedStart;
          docUpdates.scheduledDate = shiftedStart;
          docUpdates.endTime = new Date(shiftedStart.getTime() + dur * 60000);
          docUpdates.startDateTime = shiftedStart;
          docUpdates.endDateTime = docUpdates.endTime;
        } else if (updates.durationMinutes) {
          docUpdates.endTime = new Date(new Date(doc.startTime).getTime() + Number(updates.durationMinutes) * 60000);
          docUpdates.endDateTime = docUpdates.endTime;
        }
        await Meeting.findByIdAndUpdate(doc._id, { $set: docUpdates });
      }
    } else {
      inMemoryMeetings.forEach((m) => {
        if (m.seriesId === meeting.seriesId) {
          const mStart = new Date(m.startTime || m.scheduledDate);
          const matches =
            scope === 'following'
              ? mStart.getTime() >= meetingStartTime.getTime()
              : mStart.getTime() >= Date.now() - 60000;
          if (matches) {
            const docUpdates = { ...updates };
            if (timeShiftMs !== 0) {
              const shiftedStart = new Date(mStart.getTime() + timeShiftMs);
              const dur = docUpdates.durationMinutes || m.durationMinutes || 45;
              docUpdates.startTime = shiftedStart;
              docUpdates.scheduledDate = shiftedStart;
              docUpdates.endTime = new Date(shiftedStart.getTime() + dur * 60000);
              docUpdates.startDateTime = shiftedStart;
              docUpdates.endDateTime = docUpdates.endTime;
            } else if (updates.durationMinutes) {
              docUpdates.endTime = new Date(mStart.getTime() + Number(updates.durationMinutes) * 60000);
              docUpdates.endDateTime = docUpdates.endTime;
            }
            Object.assign(m, docUpdates);
          }
        }
      });
    }

    emitCalendarUpdate({ type: 'updated', meetingId: meeting.meetingId, seriesId: meeting.seriesId, scope });
    return { ...meeting, ...updates };
  }

  // Single event edit (scope === 'this')
  if (isRecurring) {
    updates.isException = true;
  }

  if (connected) {
    const updated = await Meeting.findByIdAndUpdate(meeting._id, { $set: updates }, { new: true }).lean();
    if (updates.scheduledDate || updates.startTime || updates.externalMeetingUrl) {
      const targetDate = updates.scheduledDate || updates.startTime || meeting.startTime;
      const isEventType = (updates.eventType || meeting.eventType) === 'event';
      const notifType = isEventType ? 'event_updated' : 'meeting_updated';
      const notifTitle = isEventType ? 'Event Updated' : 'Meeting Updated';
      const notifMessage = isEventType
        ? `'${meeting.title}' schedule has been updated.`
        : `'${meeting.title}' has been rescheduled.`;

      meeting.participants?.forEach((p) => {
        if (p.userId !== hostUid) {
          createNotification({
            userId: p.userId,
            userEmail: p.email,
            type: notifType,
            title: notifTitle,
            message: notifMessage,
            itemType: isEventType ? 'event' : 'meeting',
            itemId: meeting.meetingId,
            itemDate: targetDate,
            meetingId: meeting.meetingId,
            meetingTitle: meeting.title,
            actor: { userId: hostUid, name: meeting.hostName, email: meeting.hostEmail },
          });
        }
      });
      sendMeetingUpdateEmail(updated, { name: meeting.hostName, email: meeting.hostEmail }).catch((err) =>
        console.error('[MeetingService] Update email failed:', err.message)
      );
    }
    emitCalendarUpdate({ type: 'updated', meetingId: updated.meetingId, meeting: updated, scope: 'this' });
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
    if (updates.scheduledDate || updates.startTime || updates.externalMeetingUrl) {
      const targetDate = updates.scheduledDate || updates.startTime || meeting.startTime;
      const isEventType = (updates.eventType || meeting.eventType) === 'event';
      const notifType = isEventType ? 'event_updated' : 'meeting_updated';
      const notifTitle = isEventType ? 'Event Updated' : 'Meeting Updated';
      const notifMessage = isEventType
        ? `'${meeting.title}' schedule has been updated.`
        : `'${meeting.title}' has been rescheduled.`;

      meeting.participants?.forEach((p) => {
        if (p.userId !== hostUid) {
          createNotification({
            userId: p.userId,
            userEmail: p.email,
            type: notifType,
            title: notifTitle,
            message: notifMessage,
            itemType: isEventType ? 'event' : 'meeting',
            itemId: meeting.meetingId,
            itemDate: targetDate,
            meetingId: meeting.meetingId,
            meetingTitle: meeting.title,
            actor: { userId: hostUid, name: meeting.hostName, email: meeting.hostEmail },
          });
        }
      });
      sendMeetingUpdateEmail(inMemoryMeetings[memIdx], { name: meeting.hostName, email: meeting.hostEmail }).catch((err) =>
        console.error('[MeetingService] Update email failed:', err.message)
      );
    }
    emitCalendarUpdate({ type: 'updated', meetingId: inMemoryMeetings[memIdx].meetingId, meeting: inMemoryMeetings[memIdx], scope: 'this' });
    return inMemoryMeetings[memIdx];
  }

  return meeting;
};

/**
 * Reopen / Reactivate Meeting Record
 */
export const reopenMeetingRecord = async (meetingIdOrCode, callerUid) => {
  const { connected } = getDbStatus();
  const meeting = await getMeetingByIdOrCode(meetingIdOrCode);

  if (!meeting) {
    const error = new Error('Meeting not found');
    error.statusCode = 404;
    throw error;
  }

  const updates = {
    status: 'active',
  };

  if (connected) {
    const updated = await Meeting.findByIdAndUpdate(meeting._id, { $set: updates }, { new: true }).lean();
    return updated;
  }

  const memIdx = inMemoryMeetings.findIndex(
    (m) => m.meetingId === meeting.meetingId || m._id === meeting._id || m.meetingCode === meeting.meetingCode
  );
  if (memIdx !== -1) {
    inMemoryMeetings[memIdx] = {
      ...inMemoryMeetings[memIdx],
      ...updates,
    };
    return inMemoryMeetings[memIdx];
  }

  return { ...meeting, ...updates };
};

/**
 * Cancel Meeting (ONLY HOST)
 * Supports scope: 'this' | 'following' | 'all'
 */
export const cancelMeetingRecord = async (meetingIdOrCode, hostUid, { scope = 'this' } = {}) => {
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

  const meetingStartTime = new Date(meeting.startTime || meeting.scheduledDate);
  const isRecurring = Boolean(meeting.isRecurring || meeting.seriesId);

  const notifyCancelled = (cancelledCount = 1) => {
    meeting.participants?.forEach((p) => {
      if (p.userId !== hostUid) {
        createNotification({
          userId: p.userId,
          userEmail: p.email,
          type: 'meeting_cancelled',
          title: 'Meeting Cancelled',
          message: `'${meeting.title}' has been cancelled by the host.`,
          meetingId: meeting.meetingId,
          meetingTitle: meeting.title,
          itemType: meeting.eventType || 'meeting',
          itemId: meeting.meetingId,
          itemDate: meetingStartTime,
          actor: { userId: hostUid, name: meeting.hostName, email: meeting.hostEmail },
        });
      }
    });

    sendMeetingCancellationEmail(meeting, { name: meeting.hostName, email: meeting.hostEmail }).catch((err) =>
      console.error('[MeetingService] Cancellation email failed:', err.message)
    );
    emitCalendarUpdate({ type: 'cancelled', meetingId: meeting.meetingId, meetingIdOrCode, seriesId: meeting.seriesId, scope });
  };

  // Scope handling for recurring meeting series
  if (isRecurring && meeting.seriesId && scope !== 'this') {
    const filter = { seriesId: meeting.seriesId };
    if (scope === 'following') {
      filter.startTime = { $gte: meetingStartTime };
    } else if (scope === 'all') {
      filter.startTime = { $gte: new Date(Date.now() - 60000) }; // cancel upcoming occurrences only, preserving history
    }

    if (connected) {
      const res = await Meeting.updateMany(filter, { $set: { status: 'cancelled' } });
      notifyCancelled(res.modifiedCount || 1);
      return { ...meeting, status: 'cancelled', cancelledCount: res.modifiedCount };
    }

    let cancelledCount = 0;
    inMemoryMeetings.forEach((m) => {
      if (m.seriesId === meeting.seriesId) {
        const mStart = new Date(m.startTime || m.scheduledDate);
        const matches =
          scope === 'following'
            ? mStart.getTime() >= meetingStartTime.getTime()
            : mStart.getTime() >= Date.now() - 60000;
        if (matches) {
          m.status = 'cancelled';
          cancelledCount++;
        }
      }
    });
    notifyCancelled(cancelledCount);
    return { ...meeting, status: 'cancelled', cancelledCount };
  }

  // Single occurrence cancellation
  if (connected) {
    const cancelled = await Meeting.findByIdAndUpdate(
      meeting._id,
      { $set: { status: 'cancelled' } },
      { new: true }
    ).lean();
    notifyCancelled(1);
    return cancelled;
  }

  const memIdx = inMemoryMeetings.findIndex(
    (m) => m.meetingId === meeting.meetingId || m._id === meeting._id
  );
  if (memIdx !== -1) {
    inMemoryMeetings[memIdx].status = 'cancelled';
    notifyCancelled(1);
    return inMemoryMeetings[memIdx];
  }

  meeting.status = 'cancelled';
  notifyCancelled(1);
  return meeting;
};

/**
 * Validate Recurrence Schedule & Preview upcoming occurrences with conflict checks
 */
export const validateRecurrenceSchedule = async (callerUser, payload) => {
  const { scheduledDate, startTime, endTime, durationMinutes, recurrence, targetUserId } = payload;
  const start = startTime ? new Date(startTime) : new Date(scheduledDate || Date.now());
  const now = Date.now();
  if (isNaN(start.getTime()) || start.getTime() < now - 60000) {
    const error = new Error('You cannot schedule a meeting in the past. Please select a future date and time.');
    error.statusCode = 400;
    throw error;
  }

  const durMins = Number(durationMinutes) || 45;
  const normalizedRule = normalizeRecurrenceRule(recurrence, start);
  const occurrences = generateRecurrenceOccurrences({
    startDate: start,
    startTime: start,
    endTime: endTime ? new Date(endTime) : null,
    durationMinutes: durMins,
    recurrence: normalizedRule,
  });

  const { connected } = getDbStatus();
  const userId = targetUserId || callerUser.firebaseUid;
  let existingMeetings = [];

  if (connected) {
    existingMeetings = await Meeting.find({
      $or: [{ hostId: userId }, { 'participants.userId': userId }],
      status: { $ne: 'cancelled' },
    }).lean();
  } else {
    existingMeetings = inMemoryMeetings.filter(
      (m) => (m.hostId === userId || m.participants?.some((p) => p.userId === userId)) && m.status !== 'cancelled'
    );
  }

  const conflictCheck = checkOccurrencesConflicts(occurrences, existingMeetings);

  return {
    valid: true,
    summary: normalizedRule.summary,
    occurrencesCount: occurrences.length,
    occurrences: occurrences.map((o) => ({
      occurrenceIndex: o.occurrenceIndex,
      start: o.start.toISOString(),
      end: o.end.toISOString(),
      date: o.start.toISOString().split('T')[0],
      dayName: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][o.start.getDay()],
      timeFormatted: `${o.start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${o.end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    })),
    hasConflicts: conflictCheck.hasConflicts,
    conflicts: conflictCheck.conflicts,
    conflictsCount: conflictCheck.conflictsCount,
  };
};

/**
 * Validate Meeting Join Eligibility (checks status, waiting room, passcode, external link)
 */
export const validateMeetingJoinEligibility = async (meetingIdOrCode, user, passcode = '') => {
  const meeting = await getMeetingByIdOrCode(meetingIdOrCode);
  if (!meeting) {
    return {
      allowed: false,
      status: 'not_found',
      message: 'Meeting not found. Please verify your 6-digit code or link.',
    };
  }

  if (meeting.status === 'cancelled') {
    return {
      allowed: false,
      status: 'cancelled',
      meetingTitle: meeting.title,
      message: `The meeting "${meeting.title}" has been cancelled by the host.`,
    };
  }

  if (meeting.status === 'completed') {
    return {
      allowed: false,
      status: 'completed',
      meetingTitle: meeting.title,
      message: `The meeting "${meeting.title}" has ended.`,
    };
  }

  const isHost =
    meeting.hostId === user?.firebaseUid ||
    meeting.hostEmail?.toLowerCase() === user?.email?.toLowerCase();

  // If passcode required and user is not host
  if (meeting.passcode && !isHost) {
    if (!passcode || passcode.trim() !== meeting.passcode.trim()) {
      return {
        allowed: false,
        status: 'passcode_required',
        message: 'A valid passcode is required to join this meeting.',
      };
    }
  }

  const inWaitingRoom = Boolean(meeting.settings?.waitingRoom && !isHost);
  const isExternal = Boolean(meeting.meetingProvider && meeting.meetingProvider !== 'builtin' && meeting.externalMeetingUrl);

  return {
    allowed: true,
    status: meeting.status,
    isHost,
    inWaitingRoom,
    isExternal,
    externalMeetingUrl: meeting.externalMeetingUrl || '',
    meeting,
  };
};

export { getMeetingEmailLogs };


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

    // If accepted, add or update user in meeting participants with accepted invitation status
    if (status === 'accepted' && invitation.meetingId) {
      if (connected) {
        const meeting = await Meeting.findById(invitation.meetingId);
        if (meeting) {
          if (!meeting.participants) meeting.participants = [];
          const pIdx = meeting.participants.findIndex(
            (p) =>
              (user.firebaseUid && p.userId === user.firebaseUid) ||
              (p.email && p.email.toLowerCase() === email)
          );
          if (pIdx >= 0) {
            meeting.participants[pIdx].invitationStatus = 'accepted';
            meeting.participants[pIdx].userId = user.firebaseUid;
            meeting.participants[pIdx].name = user.name || meeting.participants[pIdx].name;
          } else {
            meeting.participants.push({
              userId: user.firebaseUid,
              email: user.email,
              name: user.name,
              role: 'attendee',
              invitationStatus: 'accepted',
              status: 'pending',
              joinedAt: null,
            });
          }
          await meeting.save();
        }
      } else {
        const memMeeting = inMemoryMeetings.find(
          (m) =>
            String(m._id) === String(invitation.meetingId) ||
            m.meetingId === invitation.meetingIdString
        );
        if (memMeeting) {
          if (!memMeeting.participants) memMeeting.participants = [];
          const pIdx = memMeeting.participants.findIndex(
            (p) =>
              (user.firebaseUid && p.userId === user.firebaseUid) ||
              (p.email && p.email.toLowerCase() === email)
          );
          if (pIdx >= 0) {
            memMeeting.participants[pIdx].invitationStatus = 'accepted';
            memMeeting.participants[pIdx].userId = user.firebaseUid;
            memMeeting.participants[pIdx].name = user.name || memMeeting.participants[pIdx].name;
          } else {
            memMeeting.participants.push({
              userId: user.firebaseUid,
              email: user.email,
              name: user.name,
              role: 'attendee',
              invitationStatus: 'accepted',
              status: 'pending',
              joinedAt: null,
            });
          }
        }
      }
    }

    // Notify meeting host/organizer
    if (invitation.sender?.userId) {
      createNotification({
        userId: invitation.sender.userId,
        userEmail: invitation.sender.email,
        type: status === 'accepted' ? 'invitation_accepted' : 'invitation_declined',
        title: status === 'accepted' ? 'Invitation Accepted' : 'Invitation Declined',
        message: `${user.name} has ${status} your invitation to "${invitation.meetingTitle}".`,
        meetingId: invitation.meetingIdString || invitation.meetingId,
        meetingTitle: invitation.meetingTitle,
        actor: {
          userId: user.firebaseUid,
          name: user.name,
          email: user.email,
          photo: user.profilePhoto || '',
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
  if (memInv.sender?.userId) {
    createNotification({
      userId: memInv.sender.userId,
      userEmail: memInv.sender.email,
      type: status === 'accepted' ? 'invitation_accepted' : 'invitation_declined',
      title: status === 'accepted' ? 'Invitation Accepted' : 'Invitation Declined',
      message: `${user.name} has ${status} your invitation to "${memInv.meetingTitle}".`,
      meetingId: memInv.meetingIdString || memInv.meetingId,
      meetingTitle: memInv.meetingTitle,
      actor: {
        userId: user.firebaseUid,
        name: user.name,
        email: user.email,
        photo: user.profilePhoto || '',
      },
    });
  }
  return memInv;
};

/**
 * Record participant joined / connected in DB & inMemory
 */
export const recordParticipantConnected = async (meetingIdOrCode, participantData, sessionId) => {
  const { connected } = getDbStatus();
  const now = new Date();
  const uid = participantData.userId;
  const email = participantData.email ? participantData.email.toLowerCase() : '';
  const name = participantData.name || 'Participant';
  const role = participantData.role || 'attendee';

  if (connected) {
    try {
      const meeting = await Meeting.findOne({
        $or: [{ meetingId: meetingIdOrCode }, { meetingCode: meetingIdOrCode }],
      });
      if (meeting) {
        if (meeting.status !== 'ongoing') {
          meeting.status = 'ongoing';
        }

        const existingIdx = meeting.participants.findIndex(
          (p) => (uid && p.userId === uid) || (sessionId && p.sessionId === sessionId) || (email && p.email?.toLowerCase() === email)
        );

        if (existingIdx >= 0) {
          meeting.participants[existingIdx].status = 'connected';
          meeting.participants[existingIdx].sessionId = sessionId;
          if (!meeting.participants[existingIdx].joinedAt) {
            meeting.participants[existingIdx].joinedAt = now;
          }
          meeting.participants[existingIdx].leftAt = null;
          meeting.participants[existingIdx].lastHeartbeatAt = now;
        } else {
          meeting.participants.push({
            userId: uid,
            email,
            name,
            role,
            status: 'connected',
            joinedAt: now,
            leftAt: null,
            lastHeartbeatAt: now,
            sessionId,
          });
        }
        await meeting.save();
      }
    } catch (e) {
      console.warn('[MeetingService] Error recording participant connect in Mongo:', e.message);
    }
  }

  // Also in-memory
  const memMeeting = inMemoryMeetings.find(
    (m) => m.meetingId === meetingIdOrCode || m.meetingCode === meetingIdOrCode
  );
  if (memMeeting) {
    if (memMeeting.status !== 'ongoing') {
      memMeeting.status = 'ongoing';
    }
    if (!memMeeting.participants) memMeeting.participants = [];
    const pIdx = memMeeting.participants.findIndex(
      (p) => (uid && p.userId === uid) || (sessionId && p.sessionId === sessionId) || (email && p.email?.toLowerCase() === email)
    );
    if (pIdx >= 0) {
      memMeeting.participants[pIdx].status = 'connected';
      memMeeting.participants[pIdx].sessionId = sessionId;
      if (!memMeeting.participants[pIdx].joinedAt) {
        memMeeting.participants[pIdx].joinedAt = now;
      }
      memMeeting.participants[pIdx].leftAt = null;
      memMeeting.participants[pIdx].lastHeartbeatAt = now;
    } else {
      memMeeting.participants.push({
        userId: uid,
        email,
        name,
        role,
        status: 'connected',
        joinedAt: now,
        leftAt: null,
        lastHeartbeatAt: now,
        sessionId,
      });
    }
  }
};

/**
 * Record participant disconnected or left in DB & inMemory
 */
export const recordParticipantDisconnected = async (meetingIdOrCode, { userId, email, sessionId }, reason = 'left') => {
  const { connected } = getDbStatus();
  const now = new Date();
  const statusToSet = reason === 'left' ? 'left' : 'disconnected';

  if (connected) {
    try {
      const meeting = await Meeting.findOne({
        $or: [{ meetingId: meetingIdOrCode }, { meetingCode: meetingIdOrCode }],
      });
      if (meeting && meeting.participants) {
        let changed = false;
        meeting.participants.forEach((p) => {
          if (
            (sessionId && p.sessionId === sessionId) ||
            (userId && p.userId === userId) ||
            (email && p.email?.toLowerCase() === email?.toLowerCase())
          ) {
            p.status = statusToSet;
            p.leftAt = now;
            changed = true;
          }
        });
        if (changed) {
          await meeting.save();
        }
      }
    } catch (e) {
      console.warn('[MeetingService] Error recording participant disconnect in Mongo:', e.message);
    }
  }

  // In-memory
  const memMeeting = inMemoryMeetings.find(
    (m) => m.meetingId === meetingIdOrCode || m.meetingCode === meetingIdOrCode
  );
  if (memMeeting && memMeeting.participants) {
    memMeeting.participants.forEach((p) => {
      if (
        (sessionId && p.sessionId === sessionId) ||
        (userId && p.userId === userId) ||
        (email && p.email?.toLowerCase() === email?.toLowerCase())
      ) {
        p.status = statusToSet;
        p.leftAt = now;
      }
    });
  }
};

/**
 * Update participant heartbeat in DB & memory
 */
export const updateParticipantHeartbeat = async (meetingIdOrCode, sessionId, userId) => {
  const now = new Date();
  const { connected } = getDbStatus();

  if (connected) {
    try {
      await Meeting.updateOne(
        {
          $or: [{ meetingId: meetingIdOrCode }, { meetingCode: meetingIdOrCode }],
          'participants.sessionId': sessionId,
        },
        {
          $set: {
            'participants.$.lastHeartbeatAt': now,
            'participants.$.status': 'connected',
          },
        }
      );
    } catch (e) {
      // Non-critical, ignore
    }
  }

  const memMeeting = inMemoryMeetings.find(
    (m) => m.meetingId === meetingIdOrCode || m.meetingCode === meetingIdOrCode
  );
  if (memMeeting && memMeeting.participants) {
    const p = memMeeting.participants.find(
      (item) => item.sessionId === sessionId || (userId && item.userId === userId)
    );
    if (p) {
      p.lastHeartbeatAt = now;
      p.status = 'connected';
    }
  }
};

/**
 * Auto-close meeting if empty (0 live participants)
 */
export const autoCloseMeetingIfEmpty = async (meetingIdOrCode) => {
  const { connected } = getDbStatus();
  const now = new Date();

  if (connected) {
    try {
      const meeting = await Meeting.findOne({
        $or: [{ meetingId: meetingIdOrCode }, { meetingCode: meetingIdOrCode }],
      });
      if (meeting && meeting.status === 'ongoing') {
        const start = new Date(meeting.startTime || meeting.createdAt || now);
        const durationMinutes = Math.max(1, Math.round((now.getTime() - start.getTime()) / 60000));
        meeting.status = 'completed';
        meeting.endTime = now;
        meeting.durationMinutes = durationMinutes;
        if (meeting.participants) {
          meeting.participants.forEach((p) => {
            if (!p.leftAt) {
              p.leftAt = now;
              p.status = 'disconnected';
            }
          });
        }
        await meeting.save();
      }
    } catch (e) {
      console.warn('[MeetingService] Error auto-closing empty meeting in Mongo:', e.message);
    }
  }

  const memMeeting = inMemoryMeetings.find(
    (m) => m.meetingId === meetingIdOrCode || m.meetingCode === meetingIdOrCode
  );
  if (memMeeting && memMeeting.status === 'ongoing') {
    const start = new Date(memMeeting.startTime || memMeeting.createdAt || now);
    const durationMinutes = Math.max(1, Math.round((now.getTime() - start.getTime()) / 60000));
    memMeeting.status = 'completed';
    memMeeting.endTime = now;
    memMeeting.durationMinutes = durationMinutes;
    if (memMeeting.participants) {
      memMeeting.participants.forEach((p) => {
        if (!p.leftAt) {
          p.leftAt = now;
          p.status = 'disconnected';
        }
      });
    }
  }
};

/**
 * Get shared calendar for another user (or current user) with privacy masking
 */
export const getUserSharedCalendar = async (targetUserId, requestingUser) => {
  const { connected } = getDbStatus();
  const reqUid = requestingUser?.firebaseUid || requestingUser?.uid || '';
  const reqEmail = (requestingUser?.email || '').toLowerCase().trim();

  // Find target user
  let targetUser = null;
  if (connected) {
    targetUser = await User.findOne({
      $or: [{ firebaseUid: targetUserId }, { _id: mongoose.isValidObjectId(targetUserId) ? targetUserId : null }],
    }).lean();
  } else {
    targetUser = Array.from(inMemoryUsers.values()).find(
      (u) => u.firebaseUid === targetUserId || u._id === targetUserId
    );
  }

  if (!targetUser) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  const isSelf = targetUser.firebaseUid === reqUid;
  const calendarPrefs = targetUser.preferences?.calendar || {};
  const sharingPermission = calendarPrefs.sharingPermission || 'availability_only';
  const workingHours = calendarPrefs.workingHours || { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] };

  // If private and not self, return no meetings
  if (!isSelf && sharingPermission === 'private') {
    return {
      targetUser: {
        firebaseUid: targetUser.firebaseUid,
        name: targetUser.name,
        email: targetUser.email,
        profilePhoto: targetUser.profilePhoto,
      },
      sharingPermission: 'private',
      workingHours,
      meetings: [],
    };
  }

  // Fetch target user's non-cancelled meetings
  let targetMeetings = [];
  const targetEmail = targetUser.email.toLowerCase().trim();

  if (connected) {
    targetMeetings = await Meeting.find({
      $or: [
        { hostId: targetUser.firebaseUid },
        { 'participants.userId': targetUser.firebaseUid },
        { 'participants.email': targetEmail },
      ],
      status: { $ne: 'cancelled' },
    })
      .sort({ scheduledDate: 1, startTime: 1 })
      .lean();
  } else {
    targetMeetings = inMemoryMeetings.filter((m) => {
      if (m.status === 'cancelled') return false;
      const isHost = m.hostId === targetUser.firebaseUid;
      const isPart = m.participants?.some(
        (p) => p.userId === targetUser.firebaseUid || p.email?.toLowerCase() === targetEmail
      );
      return isHost || isPart;
    });
  }

  // Process meetings according to privacy
  const sanitizedMeetings = targetMeetings.map((m) => {
    const isMeetingParticipant =
      isSelf ||
      m.hostId === reqUid ||
      m.participants?.some((p) => (reqUid && p.userId === reqUid) || (reqEmail && p.email?.toLowerCase() === reqEmail));

    // Full access if self or participant
    if (isMeetingParticipant || sharingPermission === 'details') {
      // Check if meeting or event has private flag, or is personal goal/task/focus time
      if (!isMeetingParticipant && (m.privacy === 'private' || m.privacy === 'busy_only' || m.eventType === 'focus' || m.eventType === 'goal' || m.eventType === 'task' || m.isPrivate)) {
        return {
          _id: 'busy_' + (m._id || m.meetingId),
          meetingId: 'busy_' + (m._id || m.meetingId),
          title: 'Busy',
          description: '',
          startTime: m.startTime || m.startDateTime || m.scheduledDate,
          endTime: m.endTime || m.endDateTime || new Date(new Date(m.startTime || m.scheduledDate).getTime() + (m.durationMinutes || 45) * 60000),
          durationMinutes: m.durationMinutes || 45,
          status: 'busy',
          isBusyOnly: true,
          eventType: 'busy',
          color: '#94a3b8',
          hostName: targetUser.name,
          isShared: true,
        };
      }

      return {
        ...m,
        isShared: !isSelf,
        targetUserName: targetUser.name,
      };
    }

    // Otherwise availability_only: mask details!
    return {
      _id: 'busy_' + (m._id || m.meetingId),
      meetingId: 'busy_' + (m._id || m.meetingId),
      title: 'Busy',
      description: '',
      meetingCode: '',
      meetingUrl: '',
      passcode: '',
      startTime: m.startTime || m.startDateTime || m.scheduledDate,
      endTime: m.endTime || m.endDateTime || new Date(new Date(m.startTime || m.scheduledDate).getTime() + (m.durationMinutes || 45) * 60000),
      durationMinutes: m.durationMinutes || 45,
      status: 'busy',
      isBusyOnly: true,
      eventType: 'busy',
      color: '#94a3b8',
      hostName: targetUser.name,
      isShared: true,
    };
  });

  return {
    targetUser: {
      firebaseUid: targetUser.firebaseUid,
      name: targetUser.name,
      email: targetUser.email,
      profilePhoto: targetUser.profilePhoto,
    },
    sharingPermission,
    workingHours,
    meetings: sanitizedMeetings,
  };
};

/**
 * Get availability time slots for a person on a specific date
 */
export const getUserAvailability = async (targetUserId, dateStr, durationMinutes = 30) => {
  const { connected } = getDbStatus();
  const dur = Number(durationMinutes) || 30;

  // Find user
  let user = null;
  if (connected) {
    user = await User.findOne({
      $or: [{ firebaseUid: targetUserId }, { _id: mongoose.isValidObjectId(targetUserId) ? targetUserId : null }],
    }).lean();
  } else {
    user = Array.from(inMemoryUsers.values()).find(
      (u) => u.firebaseUid === targetUserId || u._id === targetUserId
    );
  }

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  const workingHours = user.preferences?.calendar?.workingHours || { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] };
  const targetEmail = user.email.toLowerCase().trim();

  // Parse date
  const [year, month, day] = dateStr.split('-').map(Number);
  const targetDate = new Date(year, month - 1, day);
  const dayOfWeek = targetDate.getDay();

  // Check if working day
  const isWorkingDay = Array.isArray(workingHours.days) ? workingHours.days.includes(dayOfWeek) : true;

  // Fetch meetings for that day
  const startOfDay = new Date(year, month - 1, day, 0, 0, 0, 0);
  const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999);

  // Block past dates entirely
  const now = new Date();
  if (endOfDay.getTime() < now.getTime() - 60000) {
    return {
      date: dateStr,
      workingHours,
      isWorkingDay: false,
      slots: [],
      message: 'You cannot schedule a meeting in the past. Please select a future date and time.',
    };
  }

  let dayMeetings = [];
  if (connected) {
    dayMeetings = await Meeting.find({
      $or: [
        { hostId: user.firebaseUid },
        { 'participants.userId': user.firebaseUid },
        { 'participants.email': targetEmail },
      ],
      status: { $ne: 'cancelled' },
      availabilityStatus: { $ne: 'available' },
      startTime: { $gte: startOfDay, $lte: endOfDay },
    }).lean();
  } else {
    dayMeetings = inMemoryMeetings.filter((m) => {
      if (m.status === 'cancelled') return false;
      if (m.availabilityStatus === 'available') return false;
      const isHost = m.hostId === user.firebaseUid;
      const isPart = m.participants?.some(
        (p) => p.userId === user.firebaseUid || p.email?.toLowerCase() === targetEmail
      );
      if (!isHost && !isPart) return false;
      const mDate = new Date(m.startTime || m.scheduledDate);
      return mDate >= startOfDay && mDate <= endOfDay;
    });
  }

  // Parse working hours
  const [startH, startM] = (workingHours.start || '09:00').split(':').map(Number);
  const [endH, endM] = (workingHours.end || '17:00').split(':').map(Number);

  const startMinutes = (isNaN(startH) ? 9 : startH) * 60 + (isNaN(startM) ? 0 : startM);
  const endMinutes = (isNaN(endH) ? 17 : endH) * 60 + (isNaN(endM) ? 0 : endM);

  const slots = [];

  for (let m = startMinutes; m + dur <= endMinutes; m += dur) {
    const slotHour = Math.floor(m / 60);
    const slotMin = m % 60;
    const slotStart = new Date(year, month - 1, day, slotHour, slotMin, 0);
    const slotEnd = new Date(slotStart.getTime() + dur * 60000);

    // Filter out past time slots (slots that already started or passed)
    if (slotStart.getTime() <= now.getTime()) {
      continue;
    }

    // Check collision with existing meetings
    const hasConflict = dayMeetings.some((mtg) => {
      const mtgStart = new Date(mtg.startTime || mtg.scheduledDate).getTime();
      const mtgEnd = new Date(
        mtg.endTime || mtgStart + (Number(mtg.durationMinutes) || 45) * 60000
      ).getTime();
      return slotStart.getTime() < mtgEnd && slotEnd.getTime() > mtgStart;
    });

    const timeLabel = `${String(slotHour % 12 || 12).padStart(2, '0')}:${String(slotMin).padStart(2, '0')} ${slotHour >= 12 ? 'PM' : 'AM'}`;

    slots.push({
      time: timeLabel,
      start: slotStart.toISOString(),
      end: slotEnd.toISOString(),
      available: !hasConflict && isWorkingDay,
      durationMinutes: dur,
    });
  }

  return {
    date: dateStr,
    workingHours,
    isWorkingDay,
    slots,
  };
};

/**
 * Safely book a meeting slot with another user
 */
export const bookMeetingSlot = async (organizerUser, targetUserId, bookingData) => {
  const { connected } = getDbStatus();

  // Find target user
  let targetUser = null;
  if (connected) {
    targetUser = await User.findOne({
      $or: [{ firebaseUid: targetUserId }, { _id: mongoose.isValidObjectId(targetUserId) ? targetUserId : null }],
    }).lean();
  } else {
    targetUser = Array.from(inMemoryUsers.values()).find(
      (u) => u.firebaseUid === targetUserId || u._id === targetUserId
    );
  }

  if (!targetUser) {
    const error = new Error('The person you are trying to book with was not found.');
    error.statusCode = 404;
    throw error;
  }

  let start;
  if (bookingData.startTime && String(bookingData.startTime).includes('T')) {
    start = new Date(bookingData.startTime);
  } else if (bookingData.date && bookingData.startTime) {
    start = new Date(`${bookingData.date}T${bookingData.startTime}:00`);
  } else {
    start = new Date(bookingData.startTime);
  }

  const duration = Number(bookingData.durationMinutes) || 30;
  const end = bookingData.endTime ? new Date(bookingData.endTime) : new Date(start.getTime() + duration * 60000);

  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    const error = new Error('Invalid booking start or end time');
    error.statusCode = 400;
    throw error;
  }

  const nowMs = Date.now();
  if (start.getTime() < nowMs - 60000) {
    const error = new Error('You cannot schedule a meeting in the past. Please select a future date and time.');
    error.statusCode = 400;
    throw error;
  }

  // Conflict check on target user's calendar
  const targetEmail = targetUser.email.toLowerCase().trim();
  const effectiveRecurrence = bookingData.recurrence || bookingData.recurrenceRule;
  const normalizedRule = normalizeRecurrenceRule(effectiveRecurrence, start);
  const isRecurring = normalizedRule.pattern !== 'none';

  let targetMeetings = [];
  if (connected) {
    targetMeetings = await Meeting.find({
      $or: [
        { hostId: targetUser.firebaseUid },
        { 'participants.userId': targetUser.firebaseUid },
        { 'participants.email': targetEmail },
      ],
      status: { $ne: 'cancelled' },
    }).lean();
  } else {
    targetMeetings = inMemoryMeetings.filter((m) => {
      if (m.status === 'cancelled') return false;
      const isHost = m.hostId === targetUser.firebaseUid;
      const isPart = m.participants?.some(
        (p) => p.userId === targetUser.firebaseUid || p.email?.toLowerCase() === targetEmail
      );
      return isHost || isPart;
    });
  }

  if (isRecurring) {
    const occurrences = generateRecurrenceOccurrences({
      startDate: start,
      startTime: start,
      endTime: end,
      durationMinutes: duration,
      recurrence: normalizedRule,
    });
    const conflictCheck = checkOccurrencesConflicts(occurrences, targetMeetings);
    if (conflictCheck.hasConflicts && !bookingData.skipConflicts) {
      const conflictDates = conflictCheck.conflicts.map((c) => `${c.date} (${c.time})`).join(', ');
      const error = new Error(`The selected recurring schedule has conflicts with ${targetUser.name}'s calendar on: ${conflictDates}.`);
      error.statusCode = 409;
      error.conflicts = conflictCheck.conflicts;
      error.conflictsCount = conflictCheck.conflictsCount;
      throw error;
    }
  } else {
    const conflictingMeeting = targetMeetings.find((m) => {
      const mStart = new Date(m.startTime || m.scheduledDate).getTime();
      const mEnd = new Date(m.endTime || mStart + (Number(m.durationMinutes) || 45) * 60000).getTime();
      return start.getTime() < mEnd && end.getTime() > mStart;
    });

    if (conflictingMeeting) {
      const error = new Error('This time slot is no longer available. Please select another slot.');
      error.statusCode = 409;
      throw error;
    }
  }

  // Create meeting
  const meetingPayload = {
    title: bookingData.title?.trim() || `Meeting with ${targetUser.name}`,
    description: bookingData.description?.trim() || `Booked session via Vilo Calendar`,
    date: start.toISOString().split('T')[0],
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    durationMinutes: duration,
    timeZone: bookingData.timeZone || 'UTC',
    passcode: bookingData.passcode || '',
    recurrence: normalizedRule,
    skipConflicts: Boolean(bookingData.skipConflicts),
    invitees: [{ email: targetUser.email, name: targetUser.name, firebaseUid: targetUser.firebaseUid }],
    settings: {
      waitingRoom: false,
      chatEnabled: true,
      participantScreenShare: true,
    },
    eventType: 'booking',
    color: '#0284c7',
  };

  const createdMeeting = await scheduleMeetingRecord(organizerUser, meetingPayload);

  // Notify target user
  createNotification({
    userId: targetUser.firebaseUid,
    userEmail: targetUser.email,
    type: 'meeting_invitation',
    title: 'New Meeting Booked',
    message: `${organizerUser.name} booked a meeting "${createdMeeting.title}" with you on ${start.toLocaleDateString()}${isRecurring ? ` (${normalizedRule.summary})` : ''}.`,
    meetingId: createdMeeting.meetingCode || createdMeeting.meetingId,
    meetingTitle: createdMeeting.title,
    actor: {
      userId: organizerUser.firebaseUid,
      name: organizerUser.name,
      email: organizerUser.email,
    },
  });

  return createdMeeting;
};


