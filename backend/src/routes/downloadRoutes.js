import express from 'express';
import {
  getLatestAppReleases,
  getPlatformRelease,
  streamPlatformInstallerFile,
} from '../controllers/downloadController.js';

const router = express.Router();

// Public routes for download metadata & direct downloads
router.get('/latest', getLatestAppReleases);
router.get('/:platform/file', streamPlatformInstallerFile);
router.get('/:platform', getPlatformRelease);

export default router;

