import express from 'express';
import { verifyGoogleAuth, getCurrentUser, logoutUser } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Google authentication endpoint (exchanges Firebase ID token for Mongo session/user)
router.post('/google', verifyGoogleAuth);

// Protected auth endpoints
router.get('/me', protect, getCurrentUser);
router.post('/logout', protect, logoutUser);

export default router;
