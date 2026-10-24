import express from 'express';
import {
  getUserProfile,
  updateUserProfile,
  updateUserStatus,
  searchUsers,
  getCalendarSettings,
  updateCalendarSettings,
  syncRegisteredDirectory,
} from '../controllers/userController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/profile', getUserProfile);
router.put('/profile', updateUserProfile);
router.patch('/status', updateUserStatus);
router.get('/search', searchUsers);
router.post('/sync-directory', syncRegisteredDirectory);
router.get('/calendar-settings', getCalendarSettings);
router.patch('/calendar-settings', updateCalendarSettings);

export default router;
