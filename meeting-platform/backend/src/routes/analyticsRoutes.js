import express from 'express';
import {
  getOverview,
  getTrends,
  getPollAnalytics,
  getMeetingsTable,
  getMeetingDetails,
} from '../controllers/analyticsController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Require authentication for all analytics endpoints
router.use(protect);

router.get('/overview', getOverview);
router.get('/trends', getTrends);
router.get('/polls', getPollAnalytics);
router.get('/meetings', getMeetingsTable);
router.get('/meetings/:meetingId', getMeetingDetails);

export default router;
