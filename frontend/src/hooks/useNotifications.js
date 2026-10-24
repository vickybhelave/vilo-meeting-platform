import { useState, useEffect, useCallback, useRef } from 'react';
import { notificationService } from '../services/notificationService.js';
import { getSocket, connectSocket } from '../services/socket.js';
import { useAuth } from './useAuth.js';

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

  const soundCooldownRef = useRef(0);

  // Play audio chime for new notifications if sound is enabled
  const playNotificationSound = useCallback(() => {
    const soundEnabled = user?.preferences?.notifications?.soundAlerts !== false;
    if (!soundEnabled) return;

    const now = Date.now();
    if (now - soundCooldownRef.current < 2000) return; // rate limit 2s
    soundCooldownRef.current = now;

    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.12); // A5

      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + 0.35);
    } catch (e) {
      // Audio context might be restricted before user gesture
    }
  }, [user]);

  const fetchNotifications = useCallback(async () => {
    if (!user || (!user.firebaseUid && !user._id && !user.id)) return;
    const token =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem('meetflow_auth_token') || localStorage.getItem('token')
        : null;
    if (!token) return;

    try {
      setError(null);
      const data = await notificationService.getNotifications();
      if (data) {
        setNotifications(data.notifications || []);
        setUnreadCount(
          typeof data.unreadCount === 'number'
            ? data.unreadCount
            : data.notifications?.filter((n) => !n.read).length || 0
        );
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
      const notifId = notif._id || notif.id;

      setNotifications((prev) => [
        notif,
        ...prev.filter((n) => (n._id || n.id) !== notifId),
      ]);
      setUnreadCount((prev) => prev + 1);

      playNotificationSound();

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
