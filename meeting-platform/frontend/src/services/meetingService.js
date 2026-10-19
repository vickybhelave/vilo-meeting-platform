import api from './api.js';

export const meetingService = {
  async getMeetings() {
    const res = await api.get('/meetings');
    return res.data;
  },

  async createInstantMeeting(title = 'Instant Meeting', description = '', settings = {}) {
    const res = await api.post('/meetings/instant', {
      title,
      description,
      settings,
    });
    return res.data?.meeting;
  },

  async scheduleMeeting(meetingData) {
    const res = await api.post('/meetings/schedule', meetingData);
    return res.data?.meeting;
  },

  async getMeetingDetails(idOrCode) {
    const res = await api.get(`/meetings/${idOrCode}`);
    return res.data?.meeting;
  },

  async updateMeeting(idOrCode, updateData) {
    const res = await api.put(`/meetings/${idOrCode}`, updateData);
    return res.data?.meeting;
  },

  async cancelMeeting(idOrCode) {
    const res = await api.patch(`/meetings/${idOrCode}/cancel`);
    return res.data?.meeting;
  },

  async getInvitations() {
    const res = await api.get('/meetings/invitations');
    return res.data;
  },

  async sendInvitations(meetingId, invitees) {
    const res = await api.post(`/meetings/${meetingId}/invite`, { invitees });
    return res.data;
  },

  async respondToInvitation(invitationId, status) {
    const res = await api.patch(`/meetings/invitations/${invitationId}`, { status });
    return res.data?.invitation;
  },

  async getMeetingMessages(meetingId) {
    const res = await api.get(`/meetings/${meetingId}/messages`);
    return res.data?.messages || [];
  },
};
