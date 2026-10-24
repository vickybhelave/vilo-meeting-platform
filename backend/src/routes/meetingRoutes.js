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
  generateMeetingAiSummary,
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

// Publicly readable participant count for Pre-Join screen
router.get('/:id/participant-count', getActiveParticipantCount);

router.use(protect);

// Meeting creations
router.post('/', createMeeting);
router.post('/instant', createInstant);
router.post('/schedule', schedule);
router.post('/validate-recurrence', validateRecurrence);
router.post('/test-email', testEmail);

// Meeting queries
router.get('/', getMeetings);
router.get('/invitations', getInvitations);
router.patch('/invitations/:id', respondToInvite);

// Calendar sharing & availability routes
router.get('/calendar/user/:userId', getSharedCalendar);
router.get('/calendar/availability/:userId', getAvailability);
router.post('/calendar/book', bookCalendarSlot);

// Meeting by ID or Code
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
router.post('/:id/ai-summary', generateMeetingAiSummary);
router.post('/:id/end', endMeetingSession);
router.post('/:id/reopen', reopenMeeting);

export default router;
