import User, { inMemoryUsers } from '../models/User.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import Notification from '../models/Notification.js';
import Invitation from '../models/Invitation.js';
import PlatformSettings, { inMemoryPlatformSettings } from '../models/PlatformSettings.js';
import { getDbStatus } from '../config/db.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { getSuperAdminEmail } from '../services/authService.js';
import { logger } from '../utils/logger.js';

/**
 * @desc    Super Admin Overview & Metrics
 * @route   GET /api/admin/overview
 * @access  Private (Super Admin only)
 */
export const getAdminOverview = async (req, res, next) => {
  try {
    const { connected } = getDbStatus();
    const superAdminEmail = getSuperAdminEmail();

    if (connected) {
      const [
        totalUsers,
        activeUsers,
        superAdminCount,
        totalMeetings,
        upcomingMeetings,
        cancelledMeetings,
        totalNotifications,
        totalInvitations,
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isOnline: true }),
        User.countDocuments({ role: 'superadmin' }),
        Meeting.countDocuments(),
        Meeting.countDocuments({
          status: { $in: ['scheduled', 'ongoing'] },
          scheduledDate: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        }),
        Meeting.countDocuments({ status: 'cancelled' }),
        Notification.countDocuments().catch(() => 0),
        Invitation.countDocuments().catch(() => 0),
      ]);

      return successResponse(res, 'Super Admin platform overview retrieved', {
        metrics: {
          totalUsers,
          activeUsers,
          superAdminCount,
          totalMeetings,
          upcomingMeetings,
          cancelledMeetings,
          totalNotifications,
          totalInvitations,
        },
        superAdminEmail,
        serverTime: new Date(),
        uptimeSeconds: Math.floor(process.uptime()),
        databaseConnected: true,
      });
    }

    // In-memory fallback
    const allUsers = Array.from(inMemoryUsers.values());
    const allMeetings = Array.from(inMemoryMeetings.values());

    return successResponse(res, 'Super Admin platform overview retrieved (in-memory)', {
      metrics: {
        totalUsers: allUsers.length,
        activeUsers: allUsers.filter((u) => u.isOnline).length,
        superAdminCount: allUsers.filter((u) => u.role === 'superadmin').length,
        totalMeetings: allMeetings.length,
        upcomingMeetings: allMeetings.filter((m) => m.status === 'scheduled').length,
        cancelledMeetings: allMeetings.filter((m) => m.status === 'cancelled').length,
        totalNotifications: 0,
        totalInvitations: 0,
      },
      superAdminEmail,
      serverTime: new Date(),
      uptimeSeconds: Math.floor(process.uptime()),
      databaseConnected: false,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: List all platform users with management actions
 * @route   GET /api/admin/users
 * @access  Private (Super Admin only)
 */
export const getAdminUsers = async (req, res, next) => {
  try {
    const rawQuery = (req.query.q || '').trim();
    const roleFilter = (req.query.role || '').trim();
    const statusFilter = (req.query.status || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const { connected } = getDbStatus();

    if (connected) {
      const filter = {};
      if (rawQuery) {
        const safeRegex = new RegExp(rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ name: safeRegex }, { email: safeRegex }];
      }
      if (roleFilter && roleFilter !== 'all') {
        filter.role = roleFilter;
      }
      if (statusFilter && statusFilter !== 'all') {
        filter.status = statusFilter;
      }

      const users = await User.find(filter)
        .select('name email profilePhoto role status isOnline createdAt lastLogin firebaseUid')
        .sort({ role: 1, lastLogin: -1 })
        .limit(limit)
        .lean();

      return successResponse(res, 'Platform users retrieved for Super Admin', { users, total: users.length });
    }

    // In-memory fallback
    let list = Array.from(inMemoryUsers.values());
    if (rawQuery) {
      const q = rawQuery.toLowerCase();
      list = list.filter(
        (u) => (u.name && u.name.toLowerCase().includes(q)) || (u.email && u.email.toLowerCase().includes(q))
      );
    }
    if (roleFilter && roleFilter !== 'all') {
      list = list.filter((u) => u.role === roleFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      list = list.filter((u) => u.status === statusFilter);
    }

    return successResponse(res, 'Platform users retrieved for Super Admin (in-memory)', {
      users: list.slice(0, limit),
      total: list.length,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: Update user status
 * @route   PATCH /api/admin/users/:id/status
 * @access  Private (Super Admin only)
 */
export const updateUserStatusByAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['active', 'inactive', 'busy', 'away'].includes(status)) {
      return errorResponse(res, 'Invalid status provided', 400);
    }

    const { connected } = getDbStatus();
    if (connected) {
      const user = await User.findOne({
        $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { firebaseUid: id }],
      });

      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      user.status = status;
      if (status === 'inactive') {
        user.isOnline = false;
      }
      await user.save();

      logger.info(`Super Admin updated user status: ${user.email} -> ${status}`);
      return successResponse(res, 'User status updated successfully', { user });
    }

    const memUser = inMemoryUsers.get(id);
    if (!memUser) return errorResponse(res, 'User not found in memory', 404);
    memUser.status = status;
    if (status === 'inactive') memUser.isOnline = false;
    inMemoryUsers.set(id, memUser);

    return successResponse(res, 'User status updated successfully', { user: memUser });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: Delete user account
 * @route   DELETE /api/admin/users/:id
 * @access  Private (Super Admin only)
 */
export const deleteUserByAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const superAdminEmail = getSuperAdminEmail();
    const { connected } = getDbStatus();

    if (connected) {
      const user = await User.findOne({
        $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { firebaseUid: id }],
      });

      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      // Safeguard: Cannot delete the Super Admin account
      if (user.email && user.email.toLowerCase().trim() === superAdminEmail) {
        return errorResponse(res, 'Protected action: Super Admin account cannot be deleted', 403);
      }

      await User.deleteOne({ _id: user._id });
      logger.info(`Super Admin removed user: ${user.email} (${user.firebaseUid})`);
      return successResponse(res, `User ${user.email} has been removed from the platform`);
    }

    const memUser = inMemoryUsers.get(id);
    if (memUser && memUser.email === superAdminEmail) {
      return errorResponse(res, 'Protected action: Super Admin account cannot be deleted', 403);
    }
    inMemoryUsers.delete(id);
    return successResponse(res, 'User removed from in-memory directory');
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: List all platform meetings
 * @route   GET /api/admin/meetings
 * @access  Private (Super Admin only)
 */
export const getAdminMeetings = async (req, res, next) => {
  try {
    const rawQuery = (req.query.q || '').trim();
    const statusFilter = (req.query.status || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const { connected } = getDbStatus();

    if (connected) {
      const filter = {};
      if (rawQuery) {
        const safeRegex = new RegExp(rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [
          { title: safeRegex },
          { meetingId: safeRegex },
          { hostEmail: safeRegex },
          { 'host.name': safeRegex },
        ];
      }
      if (statusFilter && statusFilter !== 'all') {
        filter.status = statusFilter;
      }

      const meetings = await Meeting.find(filter)
        .sort({ scheduledDate: -1, createdAt: -1 })
        .limit(limit)
        .lean();

      return successResponse(res, 'Platform meetings retrieved for Super Admin', { meetings, total: meetings.length });
    }

    let list = Array.from(inMemoryMeetings.values());
    if (rawQuery) {
      const q = rawQuery.toLowerCase();
      list = list.filter(
        (m) =>
          (m.title && m.title.toLowerCase().includes(q)) ||
          (m.meetingId && m.meetingId.toLowerCase().includes(q)) ||
          (m.hostEmail && m.hostEmail.toLowerCase().includes(q))
      );
    }
    if (statusFilter && statusFilter !== 'all') {
      list = list.filter((m) => m.status === statusFilter);
    }

    return successResponse(res, 'Platform meetings retrieved for Super Admin (in-memory)', {
      meetings: list.slice(0, limit),
      total: list.length,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: Cancel any meeting with administrative reason
 * @route   PATCH /api/admin/meetings/:id/cancel
 * @access  Private (Super Admin only)
 */
export const cancelMeetingByAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason = 'Cancelled by Super Administrator' } = req.body;
    const { connected } = getDbStatus();

    if (connected) {
      const meeting = await Meeting.findOne({
        $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { meetingId: id }],
      });

      if (!meeting) {
        return errorResponse(res, 'Meeting not found', 404);
      }

      meeting.status = 'cancelled';
      meeting.cancellationReason = reason;
      await meeting.save();

      logger.info(`Super Admin cancelled meeting: ${meeting.meetingId} - ${meeting.title}`);
      return successResponse(res, 'Meeting cancelled by Super Admin', { meeting });
    }

    const memMeeting = inMemoryMeetings.get(id);
    if (!memMeeting) return errorResponse(res, 'Meeting not found', 404);
    memMeeting.status = 'cancelled';
    memMeeting.cancellationReason = reason;
    inMemoryMeetings.set(id, memMeeting);

    return successResponse(res, 'Meeting cancelled by Super Admin', { meeting: memMeeting });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: Delete meeting
 * @route   DELETE /api/admin/meetings/:id
 * @access  Private (Super Admin only)
 */
export const deleteMeetingByAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { connected } = getDbStatus();

    if (connected) {
      const result = await Meeting.deleteOne({
        $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { meetingId: id }],
      });

      if (result.deletedCount === 0) {
        return errorResponse(res, 'Meeting not found', 404);
      }

      logger.info(`Super Admin deleted meeting: ${id}`);
      return successResponse(res, 'Meeting deleted successfully');
    }

    inMemoryMeetings.delete(id);
    return successResponse(res, 'Meeting deleted successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: Get Platform Settings
 * @route   GET /api/admin/settings
 * @access  Private (Super Admin only)
 */
export const getPlatformSettings = async (req, res, next) => {
  try {
    const { connected } = getDbStatus();
    const superAdminEmail = getSuperAdminEmail();

    if (connected) {
      let settings = await PlatformSettings.findOne({ key: 'global_config' }).lean();
      if (!settings) {
        settings = await PlatformSettings.create({
          key: 'global_config',
          superAdminEmail,
        });
      }
      return successResponse(res, 'Platform settings retrieved', { settings });
    }

    return successResponse(res, 'Platform settings retrieved (in-memory)', {
      settings: inMemoryPlatformSettings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Super Admin: Update Platform Settings
 * @route   PUT /api/admin/settings
 * @access  Private (Super Admin only)
 */
export const updatePlatformSettings = async (req, res, next) => {
  try {
    const { notifications, meetings, calendar, platformName } = req.body;
    const { connected } = getDbStatus();
    const superAdminEmail = getSuperAdminEmail();

    const update = {
      updatedBy: req.user?.email || superAdminEmail,
      updatedAt: new Date(),
    };
    if (platformName) update.platformName = platformName;
    if (notifications) update.notifications = notifications;
    if (meetings) update.meetings = meetings;
    if (calendar) update.calendar = calendar;

    if (connected) {
      const updated = await PlatformSettings.findOneAndUpdate(
        { key: 'global_config' },
        { $set: update },
        { new: true, upsert: true }
      );

      logger.info(`Super Admin updated global platform settings: ${JSON.stringify(update)}`);
      return successResponse(res, 'Platform settings updated successfully', { settings: updated });
    }

    Object.assign(inMemoryPlatformSettings, update);
    return successResponse(res, 'Platform settings updated successfully (in-memory)', {
      settings: inMemoryPlatformSettings,
    });
  } catch (error) {
    next(error);
  }
};
