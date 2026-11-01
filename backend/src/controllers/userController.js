import User, { inMemoryUsers } from '../models/User.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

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
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @desc    Search registered users by name or email
 * @route   GET /api/users/search
 * @access  Private
 */
export const searchUsers = async (req, res, next) => {
  try {
    const rawQuery = (req.query.q || '').trim().slice(0, 80);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const currentUid = req.firebaseUid || req.user?.firebaseUid;
    const currentEmail = (req.user?.email || '').toLowerCase().trim();
    const { connected } = getDbStatus();

    if (connected) {
      try {
        const conditions = [
          {
            $or: [
              { 'preferences.privacy.searchVisibility': { $ne: 'private' } },
              { 'preferences.privacy.searchVisibility': { $exists: false } },
              { preferences: { $exists: false } },
            ],
          },
          // Only return genuine registered/logged-in users (no guests or auto-generated emails)
          { email: { $not: /@(meetflow\.io|vilo\.test|example\.com)$/i } },
          { firebaseUid: { $not: /^(guest_|anon_|sess_|user-)/i } },
        ];

        // Only exclude self if explicitly requested
        if (req.query.excludeSelf === 'true') {
          if (currentUid) conditions.push({ firebaseUid: { $ne: currentUid } });
          if (currentEmail) conditions.push({ email: { $ne: currentEmail } });
        }

        if (rawQuery) {
          const safeRegex = new RegExp(escapeRegex(rawQuery), 'i');
          conditions.push({
            $or: [
              { name: safeRegex },
              { email: safeRegex },
            ],
          });
        }

        const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };

        const users = await User.find(filter)
          .select('firebaseUid name email profilePhoto status role createdAt lastLogin isOnline')
          .sort({ lastLogin: -1, name: 1 })
          .limit(limit)
          .lean();

        return successResponse(res, 'Registered users directory search', { users });
      } catch (dbErr) {
        logger.warn(`[searchUsers] MongoDB query failed (${dbErr?.message || dbErr}), falling back to in-memory directory`);
      }
    }

    // In-memory fallback
    const allUsers = Array.from(inMemoryUsers.values()).filter((u) => {
      const uEmail = (u?.email || '').toLowerCase().trim();
      const uUid = (u?.firebaseUid || '').toLowerCase().trim();
      if (!uEmail || uEmail.endsWith('@meetflow.io') || uEmail.endsWith('@vilo.test') || uEmail.endsWith('@example.com')) return false;
      if (uUid.startsWith('guest_') || uUid.startsWith('anon_') || uUid.startsWith('sess_') || uUid.startsWith('user-')) return false;
      if (u.preferences?.privacy?.searchVisibility === 'private') return false;
      if (req.query.excludeSelf === 'true') {
        if (currentUid && u.firebaseUid === currentUid) return false;
        if (currentEmail && uEmail === currentEmail) return false;
      }
      return true;
    });

    const lowerQuery = rawQuery.toLowerCase();
    const filtered = rawQuery
      ? allUsers.filter(
          (u) =>
            (u.name && u.name.toLowerCase().includes(lowerQuery)) ||
            (u.email && u.email.toLowerCase().includes(lowerQuery))
        )
      : allUsers;

    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    return successResponse(res, 'Registered users directory search', {
      users: filtered.slice(0, limit),
    });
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
      workingHours: { start: '08:00', end: '23:30', days: [0, 1, 2, 3, 4, 5, 6] },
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

/**
 * @desc    Idempotently sync registered user directory from meetings and auth
 * @route   POST /api/users/sync-directory
 * @access  Private
 */
export const syncRegisteredDirectory = async (req, res, next) => {
  try {
    const { migrateAndSyncUsers } = await import('../utils/migrateUsers.js');
    const stats = await migrateAndSyncUsers();
    return successResponse(res, 'Registered user directory synchronized successfully', { stats });
  } catch (error) {
    next(error);
  }
};

