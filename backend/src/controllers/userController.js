import User, { inMemoryUsers } from '../models/User.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { getDbStatus } from '../config/db.js';

/**
 * @desc    Get profile
 * @route   GET /api/users/profile
 * @access  Private
 */
export const getUserProfile = async (req, res, next) => {
  try {
    return successResponse(res, 'User profile retrieved', { user: req.user });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Search registered users by name or email
 * @route   GET /api/users/search
 * @access  Private
 */
export const searchUsers = async (req, res, next) => {
  try {
    const query = (req.query.q || '').trim();
    const currentUid = req.firebaseUid;
    const { connected } = getDbStatus();

    if (connected) {
      const filter = {
        firebaseUid: { $ne: currentUid },
      };

      if (query) {
        filter.$or = [
          { name: { $regex: query, $options: 'i' } },
          { email: { $regex: query, $options: 'i' } },
        ];
      }

      const users = await User.find(filter)
        .select('firebaseUid name email profilePhoto status role')
        .limit(15)
        .lean();

      return successResponse(res, 'Users retrieved', { users });
    }

    // In-memory fallback
    const allUsers = Array.from(inMemoryUsers.values()).filter(
      (u) => u.firebaseUid !== currentUid
    );

    const filtered = query
      ? allUsers.filter(
          (u) =>
            u.name.toLowerCase().includes(query.toLowerCase()) ||
            u.email.toLowerCase().includes(query.toLowerCase())
        )
      : allUsers;

    return successResponse(res, 'Users retrieved', { users: filtered.slice(0, 15) });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update user profile
 * @route   PUT /api/users/profile
 * @access  Private
 */
export const updateUserProfile = async (req, res, next) => {
  try {
    const { name, profilePhoto, status, preferences } = req.body;
    const { connected } = getDbStatus();

    if (connected) {
      const updateData = {};
      if (name) updateData.name = name;
      if (profilePhoto !== undefined) updateData.profilePhoto = profilePhoto;
      if (status) updateData.status = status;
      if (preferences) {
        updateData.preferences = {
          ...req.user?.preferences,
          ...preferences,
        };
      }

      const updatedUser = await User.findOneAndUpdate(
        { firebaseUid: req.firebaseUid },
        { $set: updateData },
        { new: true }
      );

      return successResponse(res, 'Profile updated successfully', { user: updatedUser });
    }

    const user = inMemoryUsers.get(req.firebaseUid);
    if (user) {
      if (name) user.name = name;
      if (profilePhoto !== undefined) user.profilePhoto = profilePhoto;
      if (status) user.status = status;
      if (preferences) {
        user.preferences = {
          ...user.preferences,
          ...preferences,
        };
      }
      inMemoryUsers.set(req.firebaseUid, user);
      return successResponse(res, 'Profile updated successfully', { user });
    }

    return errorResponse(res, 'User not found', 404);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update user presence status (active, busy, away)
 * @route   PATCH /api/users/status
 * @access  Private
 */
export const updateUserStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = ['active', 'inactive', 'busy', 'away'];

    if (!validStatuses.includes(status)) {
      return errorResponse(res, 'Invalid status value', 400);
    }

    const { connected } = getDbStatus();
    if (connected) {
      const updatedUser = await User.findOneAndUpdate(
        { firebaseUid: req.firebaseUid },
        { $set: { status } },
        { new: true }
      );
      return successResponse(res, 'Status updated', { user: updatedUser });
    }

    const user = inMemoryUsers.get(req.firebaseUid);
    if (user) {
      user.status = status;
      return successResponse(res, 'Status updated', { user });
    }

    return errorResponse(res, 'User not found', 404);
  } catch (error) {
    next(error);
  }
};
