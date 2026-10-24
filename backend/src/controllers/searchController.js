import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import User, { inMemoryUsers } from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';

export const globalSearch = async (req, res, next) => {
  try {
    const rawQuery = (req.query.q || '').trim();
    if (!rawQuery) {
      return successResponse(res, 'Search results', {
        users: [],
        meetings: [],
        meetingIds: [],
        total: 0,
      });
    }

    const currentUid = req.firebaseUid;
    const { connected } = getDbStatus();
    const queryLower = rawQuery.toLowerCase();
    const normalizedCodeQuery = queryLower.replace(/[^a-z0-9]/g, '');

    let foundUsers = [];
    let foundMeetings = [];
    let foundMeetingIds = [];

    const safeRegex = new RegExp(rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    if (connected) {
      // 1. Search Users
      const userConditions = [
        {
          $or: [
            { 'preferences.privacy.searchVisibility': { $ne: 'private' } },
            { 'preferences.privacy.searchVisibility': { $exists: false } },
            { preferences: { $exists: false } },
          ],
        },
        {
          $or: [
            { name: safeRegex },
            { email: safeRegex },
          ],
        },
      ];
      if (req.query.excludeSelf === 'true') {
        if (currentUid) userConditions.push({ firebaseUid: { $ne: currentUid } });
        if (req.user?.email) userConditions.push({ email: { $ne: req.user.email.toLowerCase().trim() } });
      }

      foundUsers = await User.find({ $and: userConditions })
        .select('firebaseUid name email profilePhoto status role createdAt isOnline')
        .limit(10)
        .lean();

      // 2. Search Meetings by Title & Description
      foundMeetings = await Meeting.find({
        $or: [
          { title: { $regex: rawQuery, $options: 'i' } },
          { description: { $regex: rawQuery, $options: 'i' } },
        ],
      })
        .sort({ scheduledDate: -1 })
        .limit(10)
        .lean();

      // 3. Search Meetings by Meeting ID or Code
      foundMeetingIds = await Meeting.find({
        $or: [
          { meetingId: { $regex: rawQuery, $options: 'i' } },
          { meetingCode: { $regex: rawQuery, $options: 'i' } },
        ],
      })
        .limit(10)
        .lean();
    } else {
      // In-memory fallback
      const allUsers = Array.from(inMemoryUsers.values()).filter(
        (u) => u.firebaseUid !== currentUid
      );
      foundUsers = allUsers
        .filter(
          (u) =>
            u.name.toLowerCase().includes(queryLower) ||
            u.email.toLowerCase().includes(queryLower)
        )
        .slice(0, 10);

      foundMeetings = inMemoryMeetings
        .filter(
          (m) =>
            (m.title && m.title.toLowerCase().includes(queryLower)) ||
            (m.description && m.description.toLowerCase().includes(queryLower))
        )
        .slice(0, 10);

      foundMeetingIds = inMemoryMeetings
        .filter(
          (m) =>
            (m.meetingId && m.meetingId.toLowerCase().includes(queryLower)) ||
            (m.meetingCode && m.meetingCode.toLowerCase().includes(queryLower)) ||
            (m.meetingCode && m.meetingCode.replace(/[^a-z0-9]/g, '').includes(normalizedCodeQuery))
        )
        .slice(0, 10);
    }

    // Deduplicate meetingIds from meetings
    const meetingIdSet = new Set(foundMeetings.map((m) => m._id?.toString() || m.meetingId));
    const distinctMeetingIds = foundMeetingIds.filter(
      (m) => !meetingIdSet.has(m._id?.toString() || m.meetingId)
    );

    return successResponse(res, 'Search results', {
      users: foundUsers,
      meetings: foundMeetings,
      meetingIds: distinctMeetingIds,
      total: foundUsers.length + foundMeetings.length + distinctMeetingIds.length,
    });
  } catch (error) {
    next(error);
  }
};
