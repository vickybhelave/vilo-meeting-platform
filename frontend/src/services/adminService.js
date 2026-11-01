import api from './api.js';

export const adminService = {
  /**
   * Super Admin Overview & Platform Health
   */
  async getOverview() {
    const res = await api.get('/admin/overview');
    return res?.data || res;
  },

  /**
   * List all platform users with filter
   */
  async getUsers(params = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await api.get(`/admin/users${query ? `?${query}` : ''}`);
    return res?.data?.users || res?.users || [];
  },

  /**
   * Update user status (active/inactive/busy/away)
   */
  async updateUserStatus(userId, status) {
    const res = await api.patch(`/admin/users/${userId}/status`, { status });
    return res?.data?.user || res?.user;
  },

  /**
   * Delete user account from platform
   */
  async deleteUser(userId) {
    const res = await api.delete(`/admin/users/${userId}`);
    return res?.data || res;
  },

  /**
   * List all platform meetings
   */
  async getMeetings(params = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await api.get(`/admin/meetings${query ? `?${query}` : ''}`);
    return res?.data?.meetings || res?.meetings || [];
  },

  /**
   * Cancel meeting as Super Admin
   */
  async cancelMeeting(meetingId, reason) {
    const res = await api.patch(`/admin/meetings/${meetingId}/cancel`, { reason });
    return res?.data?.meeting || res?.meeting;
  },

  /**
   * Delete meeting
   */
  async deleteMeeting(meetingId) {
    const res = await api.delete(`/admin/meetings/${meetingId}`);
    return res?.data || res;
  },

  /**
   * Get Platform Settings
   */
  async getSettings() {
    const res = await api.get('/admin/settings');
    return res?.data?.settings || res?.settings;
  },

  /**
   * Update Platform Settings
   */
  async updateSettings(settingsData) {
    const res = await api.put('/admin/settings', settingsData);
    return res?.data?.settings || res?.settings;
  },

  /**
   * Super Admin: Get all App Releases
   */
  async getAppReleases() {
    const res = await api.get('/admin/downloads');
    return res?.data || res;
  },

  /**
   * Super Admin: Update App Release
   */
  async updateAppRelease(releaseId, releaseData) {
    const res = await api.put(`/admin/downloads/${releaseId}`, releaseData);
    return res?.data?.release || res?.release || res;
  },

  /**
   * Super Admin: Upload App Installer
   */
  async uploadAppInstaller(uploadData) {
    const res = await api.post('/admin/downloads/upload', uploadData);
    return res?.data || res;
  },
};

export default adminService;
