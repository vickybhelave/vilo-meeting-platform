import { syncGoogleUser, getUserById, updateUserOnlineStatus } from '../services/authService.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { getDbStatus } from '../config/db.js';

/**
 * @desc    Verify Google ID Token from Firebase and sync user in MongoDB
 * @route   POST /api/auth/google
 * @access  Public
 */
export const verifyGoogleAuth = async (req, res, next) => {
  try {
    const { idToken, clientProfile } = req.body;

    if (!idToken) {
      return errorResponse(res, 'Firebase ID Token is required', 400);
    }

    const user = await syncGoogleUser(idToken, clientProfile);
    const dbStatus = getDbStatus();

    return successResponse(res, 'User authenticated and synced successfully', {
      user,
      token: idToken,
      databaseConnected: dbStatus.connected,
    }, 200);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get currently authenticated user
 * @route   GET /api/auth/me
 * @access  Private (Bearer token)
 */
export const getCurrentUser = async (req, res, next) => {
  try {
    const user = await getUserById(req.firebaseUid);

    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    return successResponse(res, 'User profile retrieved', { user });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout user and mark offline
 * @route   POST /api/auth/logout
 * @access  Private (Bearer token)
 */
export const logoutUser = async (req, res, next) => {
  try {
    if (req.firebaseUid) {
      await updateUserOnlineStatus(req.firebaseUid, false);
    }

    return successResponse(res, 'Logged out successfully');
  } catch (error) {
    next(error);
  }
};
