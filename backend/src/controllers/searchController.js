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

    if (connected) {
      // 1. Search Users
      foundUsers = await User.find({
        firebaseUid: { $ne: currentUid },
        $or: [
          { name: { $regex: rawQuery, $options: 'i' } },
          { email: { $regex: rawQuery, $options: 'i' } },
        ],
      })
        .select('firebaseUid name email profilePhoto status role')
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
