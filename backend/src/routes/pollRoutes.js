import express from 'express';
import {
  getMeetingPolls,
  createMeetingPoll,
  submitVote,
  changePollStatus,
  toggleResultVisibility,
  removePoll,
} from '../controllers/pollController.js';
import { verifyFirebaseToken } from '../config/firebase.js';
import User, { inMemoryUsers } from '../models/User.js';
import { getDbStatus } from '../config/db.js';

const router = express.Router();

/**
 * Optional authentication middleware:
 * Extracts user if valid token exists, but doesn't block guests.
 */
const optionalAuth = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next();
  }

  try {
    const decodedToken = await verifyFirebaseToken(token);
    const { uid } = decodedToken;
    const { connected } = getDbStatus();

    let user = null;
    if (connected) {
      user = await User.findOne({ firebaseUid: uid });
    } else {
      user = inMemoryUsers.get(uid);
    }

    if (user) {
      req.user = user;
      req.firebaseUid = uid;
    }
  } catch (err) {
    // Ignore invalid tokens for optional auth
  }
  next();
};

router.use(optionalAuth);

// Poll routes
router.get('/:meetingId', getMeetingPolls);
router.post('/:meetingId', createMeetingPoll);
router.post('/:meetingId/:pollId/vote', submitVote);
router.patch('/:meetingId/:pollId/status', changePollStatus);
router.patch('/:meetingId/:pollId/visibility', toggleResultVisibility);
router.delete('/:meetingId/:pollId', removePoll);

export default router;
