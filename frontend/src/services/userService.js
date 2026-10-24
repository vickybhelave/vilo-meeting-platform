import api from './api.js';

export const userService = {
  /**
   * Search registered users by name or email
   * @param {string} query
   * @returns {Promise<Array>}
   */
  async searchUsers(query = '') {
    const res = await api.get(`/users/search?q=${encodeURIComponent(query)}`);
    return res?.data?.users || res?.users || (Array.isArray(res) ? res : []);
  },

  async getProfile() {
    const res = await api.get('/users/profile');
    return res.data?.user;
  },

  async syncDirectory() {
    const res = await api.post('/users/sync-directory');
    return res.data?.stats;
  },
};
