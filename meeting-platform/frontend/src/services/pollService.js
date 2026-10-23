import api from './api.js';

export const pollService = {
  /**
   * Fetch all polls for a meeting
   */
  async getPolls(meetingId, voterId = null) {
    const params = voterId ? { voterId } : {};
    const res = await api.get(`/polls/${meetingId}`, { params });
    return res?.data?.polls || [];
  },

  /**
   * Create a new poll
   */
  async createPoll(meetingId, pollData) {
    const res = await api.post(`/polls/${meetingId}`, pollData);
    return res?.data?.poll;
  },

  /**
   * Cast a vote
   */
  async castVote(meetingId, pollId, { optionIds, voterId, voterName, voterEmail }) {
    const res = await api.post(`/polls/${meetingId}/${pollId}/vote`, {
      optionIds,
      voterId,
      voterName,
      voterEmail,
    });
    return res?.data;
  },

  /**
   * Update poll status (active / closed)
   */
  async updateStatus(meetingId, pollId, status) {
    const res = await api.patch(`/polls/${meetingId}/${pollId}/status`, { status });
    return res?.data?.poll;
  },

  /**
   * Toggle live results visibility
   */
  async toggleVisibility(meetingId, pollId, showResultsLive) {
    const res = await api.patch(`/polls/${meetingId}/${pollId}/visibility`, { showResultsLive });
    return res?.data?.poll;
  },

  /**
   * Delete poll
   */
  async deletePoll(meetingId, pollId) {
    const res = await api.delete(`/polls/${meetingId}/${pollId}`);
    return res?.data;
  },
};

export default pollService;
