import { useState, useEffect, useCallback, useRef } from 'react';
import { notificationService } from '../services/notificationService.js';
import { getSocket, connectSocket } from '../services/socket.js';
import { useAuth } from './useAuth.js';

export const useNotifications = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [bannerNotice, setBannerNotice] = useState(null);
  const soundCooldownRef = useRef(0);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await notificationService.getNotifications();
      if (data) {
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('[useNotifications] fetch error:', err.message);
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
      userId: user.firebaseUid,
      email: user.email,
    });

    const handleNewNotif = (notif) => {
      setNotifications((prev) => [notif, ...prev.filter((n) => (n._id || n.id) !== (notif._id || notif.id))]);
      setUnreadCount((prev) => prev + 1);

      // Show brief notification banner toast
      setBannerNotice(notif);
      setTimeout(() => {
        setBannerNotice((curr) => ((curr?._id || curr?.id) === (notif._id || notif.id) ? null : curr));
      }, 6000);
    };

    const handleBroadcast = (payload) => {
      const uid = user.firebaseUid;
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

    socket.on('new-notification', handleNewNotif);
    socket.on('notification-broadcast', handleBroadcast);

    // Periodic poll every 25 seconds for background sync
    const interval = setInterval(fetchNotifications, 25000);

    return () => {
      socket.off('new-notification', handleNewNotif);
      socket.off('notification-broadcast', handleBroadcast);
      clearInterval(interval);
    };
  }, [user, fetchNotifications]);

  const markAsRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => ((n._id || n.id) === id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('[useNotifications] markAsRead error:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('[useNotifications] markAllAsRead error:', err);
    }
  };

  const deleteNotification = async (id) => {
    try {
      await notificationService.deleteNotification(id);
      setNotifications((prev) => {
        const item = prev.find((n) => (n._id || n.id) === id);
        if (item && !item.read) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        return prev.filter((n) => (n._id || n.id) !== id);
      });
    } catch (err) {
      console.error('[useNotifications] deleteNotification error:', err);
    }
  };

  return {
    notifications,
    unreadCount,
    loading,
    bannerNotice,
    dismissBanner: () => setBannerNotice(null),
    markAsRead,
    markAllAsRead,
    deleteNotification,
    refreshNotifications: fetchNotifications,
  };
};

export default useNotifications;
