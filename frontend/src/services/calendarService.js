import api from './api.js';

export const calendarService = {
  /**
   * Get another user's shared calendar
   */
  getSharedCalendar: async (userId) => {
    const response = await api.get(`/meetings/calendar/user/${userId}`);
    return response.data?.data || response.data || {};
  },

  /**
   * Get availability slots for a person on a specific date
   */
  getAvailability: async (userId, date, duration = 30) => {
    const response = await api.get(`/meetings/calendar/availability/${userId}`, {
      params: { date, duration },
    });
    return response.data?.data || response.data || {};
  },

  getUserAvailability: async (userId, date, duration = 30) => {
    const response = await api.get(`/meetings/calendar/availability/${userId}`, {
      params: { date, duration },
    });
    return response.data?.data || response.data || {};
  },

  /**
   * Book a slot with another user
   * Supports both (targetUserId, bookingData) and (payload)
   */
  bookCalendarSlot: async (targetUserIdOrData, bookingData) => {
    let payload;
    if (bookingData && typeof targetUserIdOrData === 'string') {
      payload = { ...bookingData, targetUserId: targetUserIdOrData };
    } else {
      payload = targetUserIdOrData;
    }
    const response = await api.post('/meetings/calendar/book', payload);
    return response.data?.data?.meeting || response.data?.data || response.data;
  },

  /**
   * Get current user's calendar settings
   */
  getCalendarSettings: async () => {
    const response = await api.get('/users/calendar-settings');
    const data = response.data?.data;
    const settings = data?.calendar || data?.settings || data;
    return { settings };
  },

  /**
   * Update calendar settings
   */
  updateCalendarSettings: async (settings) => {
    const response = await api.patch('/users/calendar-settings', settings);
    const data = response.data?.data;
    const updated = data?.calendar || data?.settings || data;
    return { settings: updated };
  },
};

export default calendarService;
