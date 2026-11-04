import { useState, useEffect, useCallback, useRef } from 'react';
import { notificationService } from '../services/notificationService.js';
import { getSocket, connectSocket } from '../services/socket.js';
import { useAuth } from './useAuth.js';
import soundService from '../services/soundService.js';
import { STORAGE_KEYS } from '../utils/constants.js';

// Module-level deduplication set shared across all useNotifications hook instances
const globalProcessedNotifIds = new Set();

export const useNotifications = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bannerNotice, setBannerNotice] = useState(null);
  const [pushPermissionStatus, setPushPermissionStatus] = useState(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });

  // Play audio chime for new notifications mapped to specific event types
  const playNotificationSound = useCallback((notif = {}) => {
    const userSoundPref = user?.preferences?.notifications?.soundAlerts !== false;
    if (!userSoundPref) return;

    const notifId = String(notif?._id || notif?.id || `${notif?.type}_${notif?.title || ''}`);
    const type = String(notif?.type || '').toLowerCase();

    // Live in-meeting participant joins/leaves are room-level events handled exclusively in-room by useWebRTC; never play general notification chime!
    if (type === 'participant_joined' || type === 'participant_left' || type.includes('participant')) {
      return;
    }

    // Map each notification type directly to its matching sound
    if (
      type === 'meeting_invitation' ||
      type === 'invitation_received' ||
      (type.includes('invitation') && !type.includes('accepted') && !type.includes('declined'))
    ) {
      soundService.playInvitationSound(notifId);
    } else if (type.includes('task') || type.includes('goal')) {
      soundService.playTaskReminderSound(notifId);
    } else if (type.includes('reminder') || type.includes('starting_soon')) {
      soundService.playMeetingReminderSound(notifId);
    } else if (type.includes('ended') || type.includes('cancelled')) {
      soundService.playMeetingEndedSound(notifId);
    } else {
      soundService.playNotificationSound(notifId);
    }
  }, [user]);

  const fetchNotifications = useCallback(async () => {
    if (!user || (!user.firebaseUid && !user._id && !user.id)) return;
    const token =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) || localStorage.getItem('token')
        : null;
    if (!token) return;

    try {
      setError(null);
      const data = await notificationService.getNotifications();
      if (data) {
        // Exclude participant join/left from persistent notifications
        const rawList = data.notifications || [];
        const filtered = rawList.filter(
          (n) => n.type !== 'participant_joined' && n.type !== 'participant_left' && !String(n.type || '').includes('participant')
        );

        // Deduplicate invitations by meetingId so a single invitation never appears twice
        const seenInvites = new Set();
        const deduplicated = [];
        for (const notif of filtered) {
          const isInvite = notif.type === 'meeting_invitation' || notif.type === 'invitation_received';
          if (isInvite && notif.meetingId) {
            const key = `invite_${notif.meetingId}`;
            if (seenInvites.has(key)) continue;
            seenInvites.add(key);
          }
          deduplicated.push(notif);
        }

        setNotifications(deduplicated);
        setUnreadCount(deduplicated.filter((n) => !n.read).length);
      }
    } catch (err) {
      const errMsg = typeof err === 'string' ? err : err?.message || 'Failed to load notifications';
      if (!errMsg.toLowerCase().includes('authorized') && !errMsg.toLowerCase().includes('token')) {
        console.warn('[useNotifications] fetch notice:', errMsg);
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();

    if (!user) return;

    // Connect socket and register user room
    const socket = connectSocket();
    socket.emit('register-user', {
      userId: user.firebaseUid || user._id,
      email: user.email,
    });

    const handleNewNotif = (notif) => {
      if (!notif) return;
      // Never display participant joined/left in persistent notifications feed
      if (
        notif.type === 'participant_joined' ||
        notif.type === 'participant_left' ||
        String(notif.type || '').includes('participant')
      ) {
        return;
      }

      const notifId = String(notif._id || notif.id || `${notif.type}_${notif.title || ''}_${notif.createdAt || ''}`);
      if (notifId && globalProcessedNotifIds.has(notifId)) {
        return; // Prevent duplicate processing and duplicate sound alerts across all components
      }
      if (notifId) {
        globalProcessedNotifIds.add(notifId);
        if (globalProcessedNotifIds.size > 250) {
          const first = globalProcessedNotifIds.values().next().value;
          globalProcessedNotifIds.delete(first);
        }
      }

      const isInvite = notif.type === 'meeting_invitation' || notif.type === 'invitation_received';

      setNotifications((prev) => {
        // If an invitation for this meeting is already in the list, replace it without duplicating
        const filteredPrev = prev.filter((n) => {
          if ((n._id || n.id) === (notif._id || notif.id)) return false;
          if (isInvite && notif.meetingId && (n.type === 'meeting_invitation' || n.type === 'invitation_received') && n.meetingId === notif.meetingId) {
            return false;
          }
          return true;
        });
        return [notif, ...filteredPrev];
      });

      setUnreadCount((prev) => prev + 1);

      playNotificationSound(notif);

      // Show browser push notification if permitted and tab is not active or user enabled push
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const sysNotif = new Notification(notif.title || 'Meeting Notification', {
            body: notif.message || 'You have a new calendar notification.',
            icon: '/favicon.ico',
            tag: notifId,
            data: {
              url: notif.meetingId ? `/meet/${notif.meetingId}` : '/calendar',
            },
          });
          sysNotif.onclick = (e) => {
            window.focus();
            const targetUrl = e.target.data?.url || '/calendar';
            window.location.href = targetUrl;
            sysNotif.close();
          };
        } catch (e) {
          console.warn('[useNotifications] Browser notification error:', e.message);
        }
      }

      // Show brief notification banner toast
      setBannerNotice(notif);
      setTimeout(() => {
        setBannerNotice((curr) => ((curr?._id || curr?.id) === notifId ? null : curr));
      }, 6000);
    };

    const handleBroadcast = (payload) => {
      const uid = user.firebaseUid || user._id;
      const email = user.email?.toLowerCase();
      if (
        payload?.targetUserId === uid ||
        (payload?.targetEmail && payload.targetEmail.toLowerCase() === email)
      ) {
        if (payload.notification) {
          handleNewNotif(payload.notification);
        }
      }
    };

    const handleRemoteRead = ({ notificationId }) => {
      setNotifications((prev) =>
        prev.map((n) => ((n._id || n.id) === notificationId ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    };

    const handleRemoteReadAll = () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    };

    const handleRemoteDismiss = ({ notificationId }) => {
      setNotifications((prev) => prev.filter((n) => (n._id || n.id) !== notificationId));
    };

    socket.on('new-notification', handleNewNotif);
    socket.on('notification-broadcast', handleBroadcast);
    socket.on('notification:read', handleRemoteRead);
    socket.on('notification:read-all', handleRemoteReadAll);
    socket.on('notification:dismissed', handleRemoteDismiss);

    // Periodic poll every 30 seconds for background sync
    const interval = setInterval(fetchNotifications, 30000);

    return () => {
      socket.off('new-notification', handleNewNotif);
      socket.off('notification-broadcast', handleBroadcast);
      socket.off('notification:read', handleRemoteRead);
      socket.off('notification:read-all', handleRemoteReadAll);
      socket.off('notification:dismissed', handleRemoteDismiss);
      clearInterval(interval);
    };
  }, [user, fetchNotifications, playNotificationSound]);

  const markAsRead = async (id) => {
    // Optimistic update
    setNotifications((prev) =>
      prev.map((n) => ((n._id || n.id) === id ? { ...n, read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await notificationService.markAsRead(id);
    } catch (err) {
      console.error('[useNotifications] markAsRead error:', err);
    }
  };

  const markAllAsRead = async () => {
    // Optimistic update
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);

    try {
      await notificationService.markAllAsRead();
    } catch (err) {
      console.error('[useNotifications] markAllAsRead error:', err);
    }
  };

  const dismissNotification = async (id) => {
    // Optimistic removal from active notification list without touching calendar item
    setNotifications((prev) => {
      const item = prev.find((n) => (n._id || n.id) === id);
      if (item && !item.read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => (n._id || n.id) !== id);
    });

    try {
      await notificationService.dismissNotification(id);
    } catch (err) {
      console.error('[useNotifications] dismissNotification error:', err);
    }
  };

  // Browser Push permission request handler
  const requestPushPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushPermissionStatus('unsupported');
      return { success: false, status: 'unsupported' };
    }

    try {
      const permission = await Notification.requestPermission();
      setPushPermissionStatus(permission);

      if (permission === 'granted') {
        // Register push subscription record with backend
        try {
          const subscription = {
            endpoint: `browser://${navigator.userAgent.replace(/[^a-zA-Z0-9]/g, '').slice(0, 30)}`,
            keys: { p256dh: 'mock-p256dh', auth: 'mock-auth' },
            device: navigator.platform || 'Browser',
            userAgent: navigator.userAgent,
          };
          await notificationService.savePushSubscription(subscription);
        } catch (subErr) {
          console.warn('[useNotifications] Push subscription save notice:', subErr.message);
        }
        return { success: true, status: 'granted' };
      }
      return { success: false, status: permission };
    } catch (err) {
      console.error('[useNotifications] Request permission failed:', err);
      return { success: false, status: 'denied', error: err.message };
    }
  };

  return {
    notifications,
    unreadCount,
    loading,
    error,
    bannerNotice,
    pushPermissionStatus,
    dismissBanner: () => setBannerNotice(null),
    markAsRead,
    markAllAsRead,
    dismissNotification,
    deleteNotification: dismissNotification, // alias
    requestPushPermission,
    refreshNotifications: fetchNotifications,
  };
};

export default useNotifications;
