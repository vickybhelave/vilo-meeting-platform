import api from './api.js';

export const notificationService = {
  async getNotifications() {
    const res = await api.get('/notifications');
    return res?.data || res;
  },

  async markAsRead(id) {
    const res = await api.patch(`/notifications/${id}/read`);
    return res?.data?.notification || res?.notification;
  },

  async markAllAsRead() {
    const res = await api.patch('/notifications/read-all');
    return res?.data || res;
  },

  async dismissNotification(id) {
    const res = await api.patch(`/notifications/${id}/dismiss`);
    return res?.data || res;
  },

  async deleteNotification(id) {
    const res = await api.delete(`/notifications/${id}`);
    return res?.data || res;
  },

  async savePushSubscription(subscription) {
    const res = await api.post('/notifications/push-subscription', { subscription });
    return res?.data || res;
  },
};

export default notificationService;
