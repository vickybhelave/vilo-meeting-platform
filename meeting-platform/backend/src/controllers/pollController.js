import {
  createPoll,
  getPollsForMeeting,
  castVote,
  updatePollStatus,
  togglePollLiveResults,
  deletePoll,
} from '../services/pollService.js';
import { getMeetingByIdOrCode } from '../services/meetingService.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

const checkModeratorPermission = async (meetingId, userId) => {
  if (!userId) return false;
  try {
    const meeting = await getMeetingByIdOrCode(meetingId);
    if (!meeting) return true;
    const hostId = meeting.hostId || meeting.host?.userId;
    if (hostId && hostId === userId) return true;
    if (Array.isArray(meeting.coHosts) && meeting.coHosts.includes(userId)) return true;
    return false;
  } catch (err) {
    logger.warn('Permission check error:', err.message);
    return false;
  }
};

export const getMeetingPolls = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const voterId = req.user?.firebaseUid || req.query.voterId || req.headers['x-voter-id'];
    const isHostOrCoHost = await checkModeratorPermission(meetingId, req.user?.firebaseUid);

    const polls = await getPollsForMeeting(meetingId, voterId, isHostOrCoHost);
    return successResponse(res, 'Polls retrieved successfully', { polls });
  } catch (error) {
    logger.error('Failed to get polls:', error);
    return errorResponse(res, error.message || 'Failed to retrieve polls', 500);
  }
};

export const createMeetingPoll = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const {
      question,
      options,
      type = 'single',
      isAnonymous = false,
      showResultsLive = true,
      allowChangeVote = false,
      status = 'active',
    } = req.body;

    const userId = req.user?.firebaseUid || req.body.userId || 'host';
    const userName = req.user?.name || req.body.userName || 'Host';
    const userEmail = req.user?.email || req.body.userEmail || '';
    const userRole = req.user?.role || 'HOST';

    const poll = await createPoll({
      meetingId,
      question,
      options,
      type,
      isAnonymous,
      showResultsLive,
      allowChangeVote,
      status,
      createdBy: {
        userId,
        name: userName,
        email: userEmail,
        role: userRole,
      },
    });

    return successResponse(res, 'Poll created successfully', { poll }, 201);
  } catch (error) {
    logger.error('Failed to create poll:', error);
    return errorResponse(res, error.message || 'Failed to create poll', 400);
  }
};

export const submitVote = async (req, res) => {
  try {
    const { meetingId, pollId } = req.params;
    const { optionIds, voterId: customVoterId, voterName, voterEmail } = req.body;

    const voterId = req.user?.firebaseUid || customVoterId || req.headers['x-voter-id'];
    if (!voterId) {
      return errorResponse(res, 'A valid voterId or session identifier is required', 400);
    }

    const name = req.user?.name || voterName || 'Participant';
    const email = req.user?.email || voterEmail || '';

    const result = await castVote({
      meetingId,
      pollId,
      voterId,
      voterName: name,
      voterEmail: email,
      optionIds,
    });

    return successResponse(res, 'Vote recorded successfully', result);
  } catch (error) {
    logger.error('Failed to cast vote:', error);
    return errorResponse(res, error.message || 'Failed to submit vote', 400);
  }
};

export const changePollStatus = async (req, res) => {
  try {
    const { meetingId, pollId } = req.params;
    const { status } = req.body;
    const actorId = req.user?.firebaseUid || req.body.userId;

    const updatedPoll = await updatePollStatus({
      meetingId,
      pollId,
      status,
      actorId,
    });

    return successResponse(res, `Poll status updated to ${status}`, { poll: updatedPoll });
  } catch (error) {
    logger.error('Failed to update poll status:', error);
    return errorResponse(res, error.message || 'Failed to update poll status', 400);
  }
};

export const toggleResultVisibility = async (req, res) => {
  try {
    const { meetingId, pollId } = req.params;
    const { showResultsLive } = req.body;
    const actorId = req.user?.firebaseUid || req.body.userId;

    const updatedPoll = await togglePollLiveResults({
      meetingId,
      pollId,
      showResultsLive,
      actorId,
    });

    return successResponse(res, 'Result visibility updated', { poll: updatedPoll });
  } catch (error) {
    logger.error('Failed to toggle results visibility:', error);
    return errorResponse(res, error.message || 'Failed to update visibility', 400);
  }
};

export const removePoll = async (req, res) => {
  try {
    const { meetingId, pollId } = req.params;
    const result = await deletePoll({ meetingId, pollId });
    return successResponse(res, 'Poll deleted successfully', result);
  } catch (error) {
    logger.error('Failed to delete poll:', error);
    return errorResponse(res, error.message || 'Failed to delete poll', 400);
  }
};
