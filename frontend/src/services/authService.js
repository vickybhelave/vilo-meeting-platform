import api from './api.js';

export const authService = {
  /**
   * Send Firebase ID token to backend for verification and Mongo sync
   */
  async loginWithGoogleToken(idToken, clientProfile) {
    const res = await api.post('/auth/google', {
      idToken,
      clientProfile,
    });
    return res.data?.data || res.data;
  },

  /**
   * Fetch current authenticated user
   */
  async getCurrentUser() {
    const res = await api.get('/auth/me');
    return res.data?.user;
  },

  /**
   * Logout user on backend
   */
  async logout() {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      // Ignore network errors on logout
    }
  },

  /**
   * Update profile information
   */
  async updateProfile(profileData) {
    const res = await api.put('/users/profile', profileData);
    return res.data?.user;
  },

  /**
   * Update presence status (active, busy, away)
   */
  async updateStatus(status) {
    const res = await api.patch('/users/status', { status });
    return res.data?.user;
  },
};
