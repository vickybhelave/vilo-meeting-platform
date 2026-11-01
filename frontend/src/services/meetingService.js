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

  async getParticipantCount(idOrCode) {
    try {
      const res = await api.get(`/meetings/${idOrCode}/participant-count`);
      return res.data?.count ?? 0;
    } catch {
      return 0;
    }
  },

  async updateMeeting(idOrCode, updateData) {
    const res = await api.put(`/meetings/${idOrCode}`, updateData);
    return res.data?.meeting;
  },

  async cancelMeeting(idOrCode, options = {}) {
    const res = await api.patch(`/meetings/${idOrCode}/cancel`, options);
    return res.data?.meeting;
  },

  async validateRecurrence(recurrenceData) {
    const res = await api.post('/meetings/validate-recurrence', recurrenceData);
    return res.data?.data || res.data;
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

  async saveRecording(meetingId, recordingData) {
    const res = await api.post(`/meetings/${meetingId}/recordings`, recordingData);
    return res.data?.recording;
  },

  async getRecordings(meetingId) {
    const res = await api.get(`/meetings/${meetingId}/recordings`);
    return res.data?.recordings || [];
  },

  async saveTranscripts(meetingId, transcripts) {
    const res = await api.post(`/meetings/${meetingId}/transcripts`, { transcripts });
    return res.data?.transcripts || res.transcripts || [];
  },

  async getTranscripts(meetingId) {
    const res = await api.get(`/meetings/${meetingId}/transcripts`);
    return res.data?.transcripts || res.transcripts || [];
  },

  async transcribeAudioChunk(meetingId, chunkData) {
    const res = await api.post(`/meetings/${meetingId}/transcribe-chunk`, chunkData);
    return res.data || res;
  },

  async validateTranscription(meetingId) {
    const res = await api.get(`/meetings/${meetingId}/transcription-validation`);
    return res.data || res;
  },

  async generateAiSummary(meetingId, data = {}) {
    const payload = typeof data === 'string' ? { transcriptText: data } : data;
    const res = await api.post(`/meetings/${meetingId}/ai-summary`, payload);
    return res;
  },

  async getMeetingSummary(meetingId) {
    const res = await api.get(`/meetings/${meetingId}/summary`);
    return res;
  },

  async updateActionItemStatus(meetingId, itemId, status) {
    const res = await api.patch(`/meetings/${meetingId}/action-items/${itemId}`, { status });
    return res;
  },

  async shareMeetingSummary(meetingId, { recipients = [], note = '' } = {}) {
    const res = await api.post(`/meetings/${meetingId}/share-summary`, { recipients, note });
    return res;
  },

  async validateJoin(idOrCode, passcode = '') {
    const res = await api.post(`/meetings/${idOrCode}/join`, { passcode });
    return res.data;
  },

  async validateSessionStatus(idOrCode, sessionId = '') {
    const res = await api.get(`/meetings/${idOrCode}/session-status`, {
      params: { sessionId },
    });
    return res.data;
  },

  async getEmailLogs(meetingId) {
    const res = await api.get(`/meetings/${meetingId}/email-logs`);
    return res.data?.emailLogs || [];
  },

  async endMeeting(meetingId, sessionData = {}) {
    const res = await api.post(`/meetings/${meetingId}/end`, sessionData);
    return res.data?.meeting;
  },

  async reopenMeeting(meetingId) {
    const res = await api.post(`/meetings/${meetingId}/reopen`);
    return res.data?.meeting;
  },
};
