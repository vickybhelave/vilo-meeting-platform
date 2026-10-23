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

/**
 * @desc    Get user's calendar preferences
 * @route   GET /api/users/calendar-settings
 * @access  Private
 */
export const getCalendarSettings = async (req, res, next) => {
  try {
    const { connected } = getDbStatus();
    let user = null;
    if (connected) {
      user = await User.findOne({ firebaseUid: req.firebaseUid }).lean();
    } else {
      user = inMemoryUsers.get(req.firebaseUid);
    }

    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }

    const calendar = user.preferences?.calendar || {
      sharingPermission: 'availability_only',
      workingHours: { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] },
      timezone: 'auto',
      defaultView: 'day',
      firstDayOfWeek: 0,
    };

    return successResponse(res, 'Calendar settings retrieved', { calendar });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update user's calendar preferences
 * @route   PATCH /api/users/calendar-settings
 * @access  Private
 */
export const updateCalendarSettings = async (req, res, next) => {
  try {
    const { sharingPermission, workingHours, timezone, defaultView, firstDayOfWeek } = req.body;
    const { connected } = getDbStatus();

    const updateFields = {};
    if (sharingPermission) updateFields['preferences.calendar.sharingPermission'] = sharingPermission;
    if (workingHours) updateFields['preferences.calendar.workingHours'] = workingHours;
    if (timezone) updateFields['preferences.calendar.timezone'] = timezone;
    if (defaultView) updateFields['preferences.calendar.defaultView'] = defaultView;
    if (typeof firstDayOfWeek === 'number') updateFields['preferences.calendar.firstDayOfWeek'] = firstDayOfWeek;

    if (connected) {
      const updatedUser = await User.findOneAndUpdate(
        { firebaseUid: req.firebaseUid },
        { $set: updateFields },
        { new: true }
      ).lean();

      return successResponse(res, 'Calendar settings updated', {
        calendar: updatedUser?.preferences?.calendar,
      });
    }

    const user = inMemoryUsers.get(req.firebaseUid);
    if (user) {
      if (!user.preferences) user.preferences = {};
      if (!user.preferences.calendar) user.preferences.calendar = {};
      Object.assign(user.preferences.calendar, req.body);
      return successResponse(res, 'Calendar settings updated', {
        calendar: user.preferences.calendar,
      });
    }

    return errorResponse(res, 'User not found', 404);
  } catch (error) {
    next(error);
  }
};

