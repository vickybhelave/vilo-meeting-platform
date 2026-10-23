import Notification, { inMemoryNotifications } from '../models/Notification.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import { getDbStatus } from '../config/db.js';

let ioInstance = null;

export const setNotificationSocketIO = (io) => {
  ioInstance = io;
};

export const emitCalendarUpdate = (payload = {}) => {
  if (ioInstance) {
    ioInstance.emit('calendar:update', {
      timestamp: Date.now(),
      ...payload,
    });
  }
};

/**
 * Create a new notification and emit real-time event via Socket.IO
 */
export const createNotification = async ({
  userId,
  userEmail,
  type,
  title,
  message,
  meetingId = '',
  meetingTitle = '',
  actor = null,
  metadata = {},
}) => {
  if (!userId && !userEmail) return null;

  const notifData = {
    userId: userId || '',
    userEmail: userEmail?.toLowerCase() || '',
    type,
    title,
    message,
    meetingId,
    meetingTitle,
    actor: actor || { userId: '', name: 'System', email: '', photo: '' },
    read: false,
    metadata,
    createdAt: new Date(),
  };

  let savedNotif = null;
  const { connected } = getDbStatus();

  if (connected) {
    try {
      const doc = await Notification.create(notifData);
      savedNotif = doc.toObject();
    } catch (e) {
      console.error('[NotificationService] Error saving notification to DB:', e.message);
    }
  }

  if (!savedNotif) {
    savedNotif = {
      _id: 'notif_' + Date.now() + Math.random().toString(36).substring(2, 6),
      ...notifData,
    };
    inMemoryNotifications.unshift(savedNotif);
    // Keep max 200 in memory
    if (inMemoryNotifications.length > 200) {
      inMemoryNotifications.pop();
    }
  }

  // Emit to user via socket if connected
  if (ioInstance) {
    const targetRoom = userId ? `user_${userId}` : `email_${userEmail?.toLowerCase()}`;
    ioInstance.to(targetRoom).emit('new-notification', savedNotif);
    ioInstance.emit('notification-broadcast', { targetUserId: userId, targetEmail: userEmail, notification: savedNotif });
  }

  return savedNotif;
};

/**
 * Get user notifications and unread count
 */
export const getUserNotifications = async (userId, userEmail) => {
  const email = userEmail?.toLowerCase();
  const { connected } = getDbStatus();

  let notifications = [];

  if (connected) {
    try {
      notifications = await Notification.find({
        $or: [
          { userId },
          ...(email ? [{ userEmail: email }] : []),
        ],
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    } catch (e) {
      console.error('[NotificationService] DB fetch error:', e.message);
    }
  }

  if (notifications.length === 0) {
    notifications = inMemoryNotifications
      .filter((n) => n.userId === userId || (email && n.userEmail?.toLowerCase() === email))
      .slice(0, 50);
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return { notifications, unreadCount };
};

/**
 * Mark notification as read
 */
export const markNotificationAsRead = async (notificationId, userId) => {
  const { connected } = getDbStatus();

  if (connected) {
    try {
      const updated = await Notification.findOneAndUpdate(
        { _id: notificationId, userId },
        { $set: { read: true } },
        { new: true }
      ).lean();
      if (updated) return updated;
    } catch (e) {
      console.error('[NotificationService] Update error:', e.message);
    }
  }

  const notif = inMemoryNotifications.find(
    (n) => (n._id === notificationId || n.id === notificationId) && n.userId === userId
  );
  if (notif) {
    notif.read = true;
    return notif;
  }

  return null;
};

/**
 * Mark all notifications as read
 */
export const markAllNotificationsAsRead = async (userId, userEmail) => {
  const email = userEmail?.toLowerCase();
  const { connected } = getDbStatus();

  if (connected) {
    try {
      await Notification.updateMany(
        {
          $or: [
            { userId },
            ...(email ? [{ userEmail: email }] : []),
          ],
          read: false,
        },
        { $set: { read: true } }
      );
    } catch (e) {
      console.error('[NotificationService] UpdateMany error:', e.message);
    }
  }

  inMemoryNotifications.forEach((n) => {
    if (n.userId === userId || (email && n.userEmail?.toLowerCase() === email)) {
      n.read = true;
    }
  });

  return true;
};

/**
 * Delete a notification
 */
export const deleteNotificationRecord = async (notificationId, userId) => {
  const { connected } = getDbStatus();

  if (connected) {
    try {
      await Notification.findOneAndDelete({ _id: notificationId, userId });
      return true;
    } catch (e) {
      console.error('[NotificationService] Delete error:', e.message);
    }
  }

  const idx = inMemoryNotifications.findIndex(
    (n) => (n._id === notificationId || n.id === notificationId) && n.userId === userId
  );
  if (idx !== -1) {
    inMemoryNotifications.splice(idx, 1);
    return true;
  }

  return false;
};

/**
 * Helper to check and notify users of meetings starting within 15 minutes (App & Email Reminders)
 */
export const checkStartingSoonMeetings = async () => {
  const now = new Date();
  const fifteenMinLater = new Date(now.getTime() + 15 * 60 * 1000);
  const { connected } = getDbStatus();

  let meetingsToCheck = [];
  if (connected) {
    try {
      meetingsToCheck = await Meeting.find({
        status: 'upcoming',
        sendReminders: { $ne: false },
        reminderSent: { $ne: true },
        scheduledDate: { $gte: now, $lte: fifteenMinLater },
      }).lean();
    } catch (e) {
      meetingsToCheck = [];
    }
  } else {
    meetingsToCheck = inMemoryMeetings.filter((m) => {
      const d = new Date(m.scheduledDate || m.startTime);
      return (
        m.status === 'upcoming' &&
        m.sendReminders !== false &&
        !m.reminderSent &&
        d >= now &&
        d <= fifteenMinLater
      );
    });
  }

  const { sendMeetingReminderEmail } = await import('./emailService.js');

  for (const m of meetingsToCheck) {
    // 1. In-app Socket Notification to Host
    await createNotification({
      userId: m.hostId,
      userEmail: m.hostEmail,
      type: 'meeting_starting_soon',
      title: 'Meeting Starting Soon',
      message: `"${m.title}" is scheduled to start in less than 15 minutes.`,
      meetingId: m.meetingId,
      meetingTitle: m.title,
      actor: { userId: 'system', name: 'Vilo System' },
    });

    // 2. Real Email Reminders to all participants
    try {
      await sendMeetingReminderEmail(m);
    } catch (err) {
      console.warn(`[Reminder Service] Email reminder failed for ${m.meetingId}:`, err.message);
    }

    // 3. Mark reminder as sent in DB & in-memory to prevent duplicate reminder emails
    if (connected) {
      try {
        await Meeting.findByIdAndUpdate(m._id, {
          $set: { reminderSent: true, reminderSentAt: new Date() },
        });
      } catch (err) {
        console.error('[Reminder Service] Failed to mark reminderSent:', err.message);
      }
    } else {
      const memM = inMemoryMeetings.find((item) => item.meetingId === m.meetingId || item._id === m._id);
      if (memM) {
        memM.reminderSent = true;
        memM.reminderSentAt = new Date();
      }
    }
  }
};

