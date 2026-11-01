import express from 'express';
import {
  createMeeting,
  createInstant,
  schedule,
  testEmail,
  getMeetings,
  getMeetingDetails,
  updateMeeting,
  cancelMeeting,
  getInvitations,
  sendMeetingInvitations,
  respondToInvite,
  validateJoin,
  getEmailLogs,
  getMeetingMessages,
  saveRecordingMetadata,
  getMeetingRecordings,
  saveMeetingTranscripts,
  getMeetingTranscripts,
  transcribeMeetingAudioChunk,
  validateMeetingTranscriptionHandler,
  generateMeetingAiSummary,
  getMeetingSummary,
  updateActionItemStatus,
  shareMeetingSummary,
  endMeetingSession,
  reopenMeeting,
  getParticipantSessionStatus,
  getActiveParticipantCount,
  getSharedCalendar,
  getAvailability,
  bookCalendarSlot,
  validateRecurrence,
} from '../controllers/meetingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Enforce authentication across all meeting routes (mandatory backend protection)
router.use(protect);

// Live participant count
router.get('/:id/participant-count', getActiveParticipantCount);

// Calendar sharing & availability routes
router.get('/calendar/user/:userId', getSharedCalendar);
router.get('/calendar/availability/:userId', getAvailability);
router.post('/calendar/book', bookCalendarSlot);

// Specific queries (must be before /:id)
router.get('/', getMeetings);
router.get('/invitations', getInvitations);
router.patch('/invitations/:id', respondToInvite);

// Meeting creations
router.post('/', createMeeting);
router.post('/instant', createInstant);
router.post('/schedule', schedule);
router.post('/validate-recurrence', validateRecurrence);
router.post('/test-email', testEmail);

// Meeting details for authorized users
router.get('/:id', getMeetingDetails);

router.get('/:id/session-status', getParticipantSessionStatus);
router.put('/:id', updateMeeting);
router.patch('/:id', updateMeeting);
router.patch('/:id/cancel', cancelMeeting);
router.post('/:id/cancel', cancelMeeting);
router.post('/:id/invite', sendMeetingInvitations);
router.post('/:id/invitations', sendMeetingInvitations);
router.post('/:id/join', validateJoin);
router.get('/:id/email-logs', getEmailLogs);
router.get('/:id/messages', getMeetingMessages);

// Recording & Transcription & AI Summary & End Meeting
router.post('/:id/recordings', saveRecordingMetadata);
router.get('/:id/recordings', getMeetingRecordings);
router.post('/:id/transcripts', saveMeetingTranscripts);
router.get('/:id/transcripts', getMeetingTranscripts);
router.post('/:id/transcribe-chunk', transcribeMeetingAudioChunk);
router.get('/:id/transcription-validation', validateMeetingTranscriptionHandler);
router.post('/:id/ai-summary', generateMeetingAiSummary);
router.post('/:id/generate-summary', generateMeetingAiSummary);
router.get('/:id/summary', getMeetingSummary);
router.patch('/:id/action-items/:itemId', updateActionItemStatus);
router.post('/:id/share-summary', shareMeetingSummary);
router.post('/:id/end', endMeetingSession);
router.post('/:id/reopen', reopenMeeting);

export default router;
