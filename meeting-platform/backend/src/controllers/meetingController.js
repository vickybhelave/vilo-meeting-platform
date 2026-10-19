import {
  createInstantMeeting,
  scheduleMeetingRecord,
  getUserMeetings,
  getMeetingByIdOrCode,
  updateMeetingRecord,
  cancelMeetingRecord,
  getUserInvitationsCategorized,
  respondToInvitation,
  createInvitations,
} from '../services/meetingService.js';
import ChatMessage, { inMemoryChatMessages } from '../models/ChatMessage.js';
import { getDbStatus } from '../config/db.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';

/**
 * @desc    Create Instant Meeting
 * @route   POST /api/meetings/instant
 * @access  Private
 */
export const createInstant = async (req, res, next) => {
  try {
    const { title, description, settings } = req.body;
    const meeting = await createInstantMeeting(req.user, {
      title,
      description,
      settings,
    });

    return successResponse(res, 'Instant meeting created successfully', { meeting }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Schedule Meeting
 * @route   POST /api/meetings/schedule
 * @access  Private
 */
export const schedule = async (req, res, next) => {
  try {
    const {
      title,
      description,
      scheduledDate,
      startTime,
      endTime,
      durationMinutes,
      passcode,
      settings,
      invitees,
    } = req.body;

    if (!title || (!scheduledDate && !startTime)) {
      return errorResponse(res, 'Title and date/time are required', 400);
    }

    const meeting = await scheduleMeetingRecord(req.user, {
      title,
      description,
      scheduledDate,
      startTime,
      endTime,
      durationMinutes,
      passcode,
      settings,
      invitees,
    });

    return successResponse(res, 'Meeting scheduled successfully', { meeting }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all user meetings (upcoming, today, recent, all)
 * @route   GET /api/meetings
 * @access  Private
 */
export const getMeetings = async (req, res, next) => {
  try {
    const data = await getUserMeetings(req.firebaseUid, req.user.email);
    return successResponse(res, 'Meetings retrieved successfully', data);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get Meeting Details by ID or Code
 * @route   GET /api/meetings/:id
 * @access  Private
 */
export const getMeetingDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const meeting = await getMeetingByIdOrCode(id);

    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    return successResponse(res, 'Meeting details retrieved', { meeting });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Meeting Settings / Info (ONLY HOST)
 * @route   PUT /api/meetings/:id
 * @access  Private
 */
export const updateMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updated = await updateMeetingRecord(id, req.firebaseUid, req.body);
    return successResponse(res, 'Meeting updated successfully', { meeting: updated });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Cancel Meeting (ONLY HOST)
 * @route   PATCH /api/meetings/:id/cancel
 * @access  Private
 */
export const cancelMeeting = async (req, res, next) => {
  try {
    const { id } = req.params;
    const cancelled = await cancelMeetingRecord(id, req.firebaseUid);
    return successResponse(res, 'Meeting cancelled successfully', { meeting: cancelled });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Get Invitations for Authenticated User
 * @route   GET /api/meetings/invitations
 * @access  Private
 */
export const getInvitations = async (req, res, next) => {
  try {
    const data = await getUserInvitationsCategorized(req.user.email, req.firebaseUid);
    return successResponse(res, 'Invitations retrieved successfully', data);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Send Invitations for an existing meeting
 * @route   POST /api/meetings/:id/invite
 * @access  Private
 */
export const sendMeetingInvitations = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { invitees } = req.body;

    const meeting = await getMeetingByIdOrCode(id);
    if (!meeting) {
      return errorResponse(res, 'Meeting not found', 404);
    }

    if (!Array.isArray(invitees) || invitees.length === 0) {
      return errorResponse(res, 'Invitees list is required', 400);
    }

    await createInvitations(meeting, invitees, req.user);
    return successResponse(res, 'Invitations sent successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Respond to an Invitation (accept or decline)
 * @route   PATCH /api/meetings/invitations/:id
 * @access  Private
 */
export const respondToInvite = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['accepted', 'declined'].includes(status)) {
      return errorResponse(res, 'Status must be accepted or declined', 400);
    }

    const updated = await respondToInvitation(id, status, req.user);
    return successResponse(res, `Invitation ${status} successfully`, { invitation: updated });
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * @desc    Get Chat Messages for a Meeting from MongoDB
 * @route   GET /api/meetings/:id/messages
 * @access  Private
 */
export const getMeetingMessages = async (req, res, next) => {
  try {
    const { id } = req.params;
    const uid = req.firebaseUid;
    const { connected } = getDbStatus();

    let messages = [];
    if (connected) {
      messages = await ChatMessage.find({
        $and: [
          { $or: [{ meetingId: id }, { meetingCode: id }] },
          {
            $or: [
              { type: { $in: ['user', 'system'] } },
              { 'sender.userId': uid },
              { 'recipient.userId': uid },
            ],
          },
        ],
      })
        .sort({ timestamp: 1 })
        .limit(150)
        .lean();
    } else {
      messages = inMemoryChatMessages.filter(
        (m) =>
          (m.meetingId === id || m.meetingCode === id) &&
          (m.type !== 'private' || m.sender?.userId === uid || m.recipient?.userId === uid)
      );
    }

    return successResponse(res, 'Chat messages retrieved', { messages });
  } catch (error) {
    next(error);
  }
};
