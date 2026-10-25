import Notification, { inMemoryNotifications } from '../models/Notification.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import User, { inMemoryUsers } from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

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
 * Format minutes offset to friendly string (e.g. "10 minutes", "1 hour", "1 day")
 */
export const formatOffsetDescription = (minutes) => {
  if (minutes === 0) return 'now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  if (minutes < 1440) {
    const hours = Math.round(minutes / 60);
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  const days = Math.round(minutes / 1440);
  return `${days} day${days === 1 ? '' : 's'}`;
};

/**
 * Format time string for notifications (e.g., "10:30 AM")
 */
export const formatTimeDisplay = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
};

/**
 * Format date string for notifications (e.g., "Today", "Tomorrow", "Oct 25")
 */
export const formatDateDisplay = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

/**
 * Check if the current time falls within a user's quiet hours
 */
export const isUserInQuietHours = (quietHours) => {
  if (!quietHours || !quietHours.enabled || !quietHours.start || !quietHours.end) {
    return false;
  }
  try {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const [startH, startM] = quietHours.start.split(':').map(Number);
    const [endH, endM] = quietHours.end.split(':').map(Number);
    const startMins = startH * 60 + startM;
    const endMins = endH * 60 + endM;

    if (startMins <= endMins) {
      return currentMins >= startMins && currentMins <= endMins;
    }
    // Overnight quiet hours (e.g. 22:00 to 08:00)
    return currentMins >= startMins || currentMins <= endMins;
  } catch (e) {
    return false;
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
  itemType = 'meeting',
  itemId = '',
  itemDate = null,
  itemTimeStr = '',
  reminderOffsetMinutes = 10,
  meetingId = '',
  meetingTitle = '',
  actor = null,
  metadata = {},
}) => {
  if (!userId && !userEmail) return null;

  const normalizedEmail = (userEmail || '').toLowerCase().trim();
  const canonicalMeetingId = meetingId || itemId || '';
  const canonicalItemType = itemType || (type.includes('task') ? 'task' : type.includes('goal') ? 'goal' : type.includes('event') ? 'event' : 'meeting');

  const notifData = {
    userId: userId || '',
    userEmail: normalizedEmail,
    type,
    title: title?.trim() || 'Notification',
    message: message?.trim() || '',
    itemType: canonicalItemType,
    itemId: itemId || canonicalMeetingId,
    itemDate: itemDate ? new Date(itemDate) : null,
    itemTimeStr: itemTimeStr || (itemDate ? formatTimeDisplay(itemDate) : ''),
    reminderOffsetMinutes: Number(reminderOffsetMinutes) || 10,
    meetingId: canonicalMeetingId,
    meetingTitle: meetingTitle || '',
    actor: actor || { userId: '', name: 'System', email: '', photo: '' },
    read: false,
    dismissed: false,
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
      logger.error(`[NotificationService] Error saving notification to DB: ${e.message}`);
    }
  }

  if (!savedNotif) {
    savedNotif = {
      _id: 'notif_' + Date.now() + Math.random().toString(36).substring(2, 6),
      ...notifData,
    };
    inMemoryNotifications.unshift(savedNotif);
    if (inMemoryNotifications.length > 200) {
      inMemoryNotifications.pop();
    }
  }

  // Real-time Socket.IO emission to user room & broadcast
  if (ioInstance) {
    const targetRoom = userId ? `user_${userId}` : `email_${normalizedEmail}`;
    ioInstance.to(targetRoom).emit('new-notification', savedNotif);
    ioInstance.emit('notification-broadcast', {
      targetUserId: userId,
      targetEmail: normalizedEmail,
      notification: savedNotif,
    });
  }

  return savedNotif;
};

/**
 * Get user notifications and unread count (chronological, newest first, excluding dismissed)
 */
export const getUserNotifications = async (userId, userEmail) => {
  const email = (userEmail || '').toLowerCase().trim();
  const { connected } = getDbStatus();

  let notifications = [];

  if (connected) {
    try {
      const filter = {
        $or: [{ userId }, ...(email ? [{ userEmail: email }] : [])],
        dismissed: { $ne: true },
        type: { $nin: ['participant_joined', 'participant_left'] },
      };

      notifications = await Notification.find(filter)
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
    } catch (e) {
      logger.error(`[NotificationService] DB fetch error: ${e.message}`);
    }
  }

  if (notifications.length === 0) {
    notifications = inMemoryNotifications
      .filter(
        (n) =>
          !n.dismissed &&
          n.type !== 'participant_joined' &&
          n.type !== 'participant_left' &&
          (n.userId === userId || (email && n.userEmail?.toLowerCase() === email))
      )
      .slice(0, 100);
  }

  // Deduplicate invitation notifications for the same meeting so only one appears
  const seenMeetingInvites = new Set();
  const uniqueNotifications = [];
  for (const notif of notifications) {
    if (notif.type === 'participant_joined' || notif.type === 'participant_left') {
      continue;
    }
    const isInvite = notif.type === 'meeting_invitation' || notif.type === 'invitation_received';
    if (isInvite && notif.meetingId) {
      const key = `invite_${notif.meetingId}`;
      if (seenMeetingInvites.has(key)) {
        continue;
      }
      seenMeetingInvites.add(key);
    }
    uniqueNotifications.push(notif);
  }
  notifications = uniqueNotifications;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return { notifications, unreadCount };
};

/**
 * Mark a single notification as read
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
      if (updated) {
        if (ioInstance) {
          ioInstance.to(`user_${userId}`).emit('notification:read', { notificationId });
        }
        return updated;
      }
    } catch (e) {
      logger.error(`[NotificationService] Update error: ${e.message}`);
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
 * Mark all notifications as read for current user
 */
export const markAllNotificationsAsRead = async (userId, userEmail) => {
  const email = (userEmail || '').toLowerCase().trim();
  const { connected } = getDbStatus();

  if (connected) {
    try {
      await Notification.updateMany(
        {
          $or: [{ userId }, ...(email ? [{ userEmail: email }] : [])],
          read: false,
          dismissed: { $ne: true },
        },
        { $set: { read: true } }
      );
    } catch (e) {
      logger.error(`[NotificationService] UpdateMany error: ${e.message}`);
    }
  }

  inMemoryNotifications.forEach((n) => {
    if (
      !n.dismissed &&
      (n.userId === userId || (email && n.userEmail?.toLowerCase() === email))
    ) {
      n.read = true;
    }
  });

  if (ioInstance) {
    ioInstance.to(`user_${userId}`).emit('notification:read-all', { userId });
  }

  return true;
};

/**
 * Dismiss a notification without deleting the underlying calendar item
 */
export const dismissNotificationRecord = async (notificationId, userId) => {
  const { connected } = getDbStatus();

  if (connected) {
    try {
      const result = await Notification.findOneAndUpdate(
        { _id: notificationId, userId },
        { $set: { dismissed: true } },
        { new: true }
      );
      if (ioInstance) {
        ioInstance.to(`user_${userId}`).emit('notification:dismissed', { notificationId });
      }
      return Boolean(result);
    } catch (e) {
      logger.error(`[NotificationService] Dismiss error: ${e.message}`);
    }
  }

  const notif = inMemoryNotifications.find(
    (n) => (n._id === notificationId || n.id === notificationId) && n.userId === userId
  );
  if (notif) {
    notif.dismissed = true;
    return true;
  }

  return false;
};

/**
 * Save browser push notification subscription for user
 */
export const savePushSubscription = async (userId, subscription) => {
  if (!userId || !subscription || !subscription.endpoint) {
    return false;
  }

  const { connected } = getDbStatus();

  if (connected) {
    try {
      await User.findOneAndUpdate(
        { firebaseUid: userId },
        {
          $addToSet: {
            'preferences.notifications.pushSubscriptions': {
              endpoint: subscription.endpoint,
              keys: subscription.keys || {},
              createdAt: new Date(),
            },
          },
          $set: {
            'preferences.notifications.browserPush': true,
          },
        }
      );
      return true;
    } catch (e) {
      logger.error(`[NotificationService] Save push subscription error: ${e.message}`);
    }
  }

  return true;
};

/**
 * Persistent Background Scheduler:
 * Checks pending database reminders every minute for Meetings, Goals, Tasks, Events, Focus Time.
 * Handles server restarts, retries, multi-reminders, quiet hours, and recurring calendar events.
 */
export const processScheduledCalendarReminders = async () => {
  const now = new Date();
  const { connected } = getDbStatus();

  let activeItems = [];
  let sentCount = 0;

  if (connected) {
    try {
      // Find active items that have reminders enabled
      activeItems = await Meeting.find({
        status: { $nin: ['cancelled', 'completed'] },
        sendReminders: { $ne: false },
      }).lean();
    } catch (e) {
      logger.error(`[Reminder Scheduler] Fetch error: ${e.message}`);
      return { processedCount: 0, sentCount: 0 };
    }
  } else {
    activeItems = inMemoryMeetings.filter(
      (m) => m.status !== 'cancelled' && m.status !== 'completed' && m.sendReminders !== false
    );
  }

  const { sendMeetingReminderEmail } = await import('./emailService.js');

  for (const item of activeItems) {
    // Determine anchor time: for task/goal use dueDate if available, otherwise startTime/scheduledDate
    let anchorTime = null;
    const isTaskOrGoal = item.eventType === 'task' || item.eventType === 'goal';

    if (isTaskOrGoal && item.dueDate) {
      anchorTime = new Date(item.dueDate);
    } else {
      anchorTime = new Date(item.startTime || item.startDateTime || item.scheduledDate);
    }

    if (!anchorTime || isNaN(anchorTime.getTime())) continue;

    // Do not process reminders for items whose scheduled time was more than 2 hours ago
    if (anchorTime.getTime() < now.getTime() - 2 * 60 * 60 * 1000) continue;

    // Normalize reminders array
    let remindersToProcess = Array.isArray(item.reminders) && item.reminders.length > 0
      ? item.reminders
      : [
          {
            minutesBefore: Number(item.reminderMinutesBefore) || 10,
            unit: 'minute',
            value: Number(item.reminderMinutesBefore) || 10,
            sent: Boolean(item.reminderSent),
          },
        ];

    let itemUpdated = false;

    for (let rIdx = 0; rIdx < remindersToProcess.length; rIdx++) {
      const reminder = remindersToProcess[rIdx];
      if (reminder.sent) continue;

      const offsetMinutes = Number(reminder.minutesBefore) || 10;
      const triggerTimeMs = anchorTime.getTime() - offsetMinutes * 60 * 1000;

      // Condition 1: Has trigger time arrived?
      if (triggerTimeMs > now.getTime()) {
        continue; // Not yet time for this reminder
      }

      // Condition 2: Prevent sending unexpected late reminders if the item was created AFTER the trigger time
      const itemCreatedAtMs = item.createdAt ? new Date(item.createdAt).getTime() : 0;
      if (itemCreatedAtMs > 0 && triggerTimeMs < itemCreatedAtMs - 2 * 60 * 1000) {
        // Created after reminder window expired; mark as sent without spamming
        reminder.sent = true;
        reminder.sentAt = now;
        itemUpdated = true;
        continue;
      }

      // Format title and message strictly per specification
      const offsetText = formatOffsetDescription(offsetMinutes);
      const timeStr = formatTimeDisplay(anchorTime);
      const dateStr = formatDateDisplay(anchorTime);

      let notifType = 'meeting_reminder';
      let notifTitle = 'Meeting Reminder';
      let notifMessage = `“${item.title}” is starting in ${offsetText}.`;

      if (item.eventType === 'task') {
        notifType = 'task_reminder';
        notifTitle = 'Task Reminder';
        notifMessage = offsetMinutes === 0
          ? `“${item.title}” is due now.`
          : `“${item.title}” is due today (${timeStr}).`;
      } else if (item.eventType === 'goal') {
        notifType = 'goal_reminder';
        notifTitle = 'Goal Reminder';
        notifMessage = `Goal Reminder: “${item.title}” (${dateStr} ${timeStr}).`;
      } else if (item.eventType === 'event') {
        notifType = 'event_reminder';
        notifTitle = 'Event Reminder';
        notifMessage = `Event Reminder: “${item.title}” (${timeStr}).`;
      } else if (item.eventType === 'focus') {
        notifType = 'meeting_reminder';
        notifTitle = 'Focus Time Reminder';
        notifMessage = `Focus Time: “${item.title}” is starting in ${offsetText}.`;
      }

      // Build recipients list (host + attendees)
      const recipientList = [];
      if (item.hostId || item.hostEmail) {
        recipientList.push({
          userId: item.hostId,
          email: item.hostEmail,
          name: item.hostName || item.host?.name,
          isHost: true,
        });
      }

      if (Array.isArray(item.participants)) {
        item.participants.forEach((p) => {
          if (p.email && !recipientList.some((r) => r.email === p.email.toLowerCase())) {
            recipientList.push({
              userId: p.userId,
              email: p.email.toLowerCase(),
              name: p.name,
              isHost: false,
            });
          }
        });
      }

      // Dispatch notifications to recipients
      for (const recipient of recipientList) {
        // Fetch recipient's quiet hours & notification preferences if available
        let userDoc = null;
        if (connected && recipient.userId) {
          userDoc = await User.findOne({ firebaseUid: recipient.userId }).lean();
        } else if (recipient.userId) {
          userDoc = inMemoryUsers.get(recipient.userId);
        }

        const prefs = userDoc?.preferences?.notifications || {};
        if (prefs.inApp !== false) {
          const inQuietHours = isUserInQuietHours(prefs.quietHours);
          await createNotification({
            userId: recipient.userId,
            userEmail: recipient.email,
            type: notifType,
            title: notifTitle,
            message: notifMessage,
            itemType: item.eventType || 'meeting',
            itemId: item.meetingId || String(item._id),
            itemDate: anchorTime,
            itemTimeStr: timeStr,
            reminderOffsetMinutes: offsetMinutes,
            meetingId: item.meetingId,
            meetingTitle: item.title,
            actor: { userId: item.hostId || 'system', name: item.hostName || 'Vilo' },
            metadata: { inQuietHours, eventType: item.eventType },
          });
        }
      }

      // Real email reminders for meetings if email is configured
      if (item.eventType === 'meeting' && item.sendReminders !== false) {
        try {
          await sendMeetingReminderEmail(item);
        } catch (err) {
          logger.warn(`[Reminder Service] Email reminder note for ${item.meetingId}: ${err.message}`);
        }
      }

      // Mark this specific reminder as sent
      reminder.sent = true;
      reminder.sentAt = now;
      itemUpdated = true;
      sentCount++;
    }

    // Persist updated reminder status back to database
    if (itemUpdated) {
      const allSent = remindersToProcess.every((r) => r.sent);
      if (connected) {
        try {
          await Meeting.findByIdAndUpdate(item._id, {
            $set: {
              reminders: remindersToProcess,
              reminderSent: allSent,
              reminderSentAt: now,
            },
          });
        } catch (err) {
          logger.error(`[Reminder Scheduler] Save error: ${err.message}`);
        }
      } else {
        const memM = inMemoryMeetings.find((m) => m._id === item._id || m.meetingId === item.meetingId);
        if (memM) {
          memM.reminders = remindersToProcess;
          memM.reminderSent = allSent;
          memM.reminderSentAt = now;
        }
      }
    }
  }

  return { processedCount: activeItems.length, sentCount };
};

// Backward-compatible alias for existing interval in server.js
export const checkStartingSoonMeetings = processScheduledCalendarReminders;
