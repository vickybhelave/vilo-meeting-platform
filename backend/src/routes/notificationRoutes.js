import express from 'express';
import {
  getNotifications,
  markAsRead,
  markAllRead,
  dismissNotification,
  savePushSubscriptionEndpoint,
} from '../controllers/notificationController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getNotifications);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markAsRead);
router.patch('/:id/dismiss', dismissNotification);
router.delete('/:id', dismissNotification);
router.post('/push-subscription', savePushSubscriptionEndpoint);

export default router;
