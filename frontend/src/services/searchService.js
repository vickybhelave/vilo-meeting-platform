import api from './api.js';

export const searchService = {
  /**
   * Search registered users directory by partial name or email
   * @param {string} query
   * @returns {Promise<Array>}
   */
  async searchUsers(query = '') {
    const res = await api.get('/users/search', {
      params: { q: query },
    });
    return res?.data?.users || res?.users || (Array.isArray(res) ? res : []);
  },

  /**
   * Global search across users and meetings
   * @param {string} query
   * @returns {Promise<Object>}
   */
  async search(query) {
    const res = await api.get('/search', {
      params: { q: query },
    });
    return res.data;
  },
};

export default searchService;
