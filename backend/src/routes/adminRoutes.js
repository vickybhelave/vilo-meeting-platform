import express from 'express';
import {
  getAdminOverview,
  getAdminUsers,
  updateUserStatusByAdmin,
  deleteUserByAdmin,
  getAdminMeetings,
  cancelMeetingByAdmin,
  deleteMeetingByAdmin,
  getPlatformSettings,
  updatePlatformSettings,
  getAdminAppReleases,
  updateAppReleaseByAdmin,
  uploadAppInstallerFileByAdmin,
} from '../controllers/adminController.js';
import { protect, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// Enforce both genuine session authentication AND verified Super Admin role
router.use(protect, requireSuperAdmin);

// Overview & Metrics
router.get('/overview', getAdminOverview);

// User Management
router.get('/users', getAdminUsers);
router.patch('/users/:id/status', updateUserStatusByAdmin);
router.delete('/users/:id', deleteUserByAdmin);

// Meeting Management
router.get('/meetings', getAdminMeetings);
router.patch('/meetings/:id/cancel', cancelMeetingByAdmin);
router.delete('/meetings/:id', deleteMeetingByAdmin);

// Platform Configuration
router.get('/settings', getPlatformSettings);
router.put('/settings', updatePlatformSettings);

// App Releases & Downloads Management
router.get('/downloads', getAdminAppReleases);
router.put('/downloads/:id', updateAppReleaseByAdmin);
router.post('/downloads/upload', uploadAppInstallerFileByAdmin);

export default router;
