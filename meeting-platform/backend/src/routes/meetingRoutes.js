import express from 'express';
import {
  createInstant,
  schedule,
  getMeetings,
  getMeetingDetails,
  updateMeeting,
  cancelMeeting,
  getInvitations,
  sendMeetingInvitations,
  respondToInvite,
  getMeetingMessages,
} from '../controllers/meetingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

// Meeting creations
router.post('/', createInstant);
router.post('/instant', createInstant);
router.post('/schedule', schedule);

// Meeting queries
router.get('/', getMeetings);
router.get('/invitations', getInvitations);
router.patch('/invitations/:id', respondToInvite);

// Meeting by ID or Code
router.get('/:id', getMeetingDetails);
router.put('/:id', updateMeeting);
router.patch('/:id/cancel', cancelMeeting);
router.post('/:id/invite', sendMeetingInvitations);
router.get('/:id/messages', getMeetingMessages);

export default router;
