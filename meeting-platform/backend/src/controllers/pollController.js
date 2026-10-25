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

/**
 * Check if the user is a host or co-host for the meeting
 */
const checkModeratorPermission = async (meetingId, userId) => {
  if (!userId) return false;
  try {
    const meeting = await getMeetingByIdOrCode(meetingId);
    if (!meeting) return true; // Ad-hoc / in-memory meetings allow creator
    const hostId = meeting.hostId || meeting.host?.userId;
    if (hostId && hostId === userId) return true;
    if (Array.isArray(meeting.coHosts) && meeting.coHosts.includes(userId)) return true;
    return false;
  } catch (err) {
    logger.warn('Permission check error:', err.message);
    return false;
  }
};

/**
 * @desc    Get all polls for a meeting
 * @route   GET /api/polls/:meetingId
 * @access  Public / Protected (participants or guests)
 */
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

/**
 * @desc    Create a new poll
 * @route   POST /api/polls/:meetingId
 * @access  Host or Co-Host
 */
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
      closingMode = 'manual',
      durationMinutes = null,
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
      closingMode,
      durationMinutes,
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

/**
 * @desc    Submit or update a vote
 * @route   POST /api/polls/:meetingId/:pollId/vote
 * @access  Public / Participants
 */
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

/**
 * @desc    Update poll status (launch or close)
 * @route   PATCH /api/polls/:meetingId/:pollId/status
 * @access  Host or Co-Host or Poll Creator
 */
export const changePollStatus = async (req, res) => {
  try {
    const { meetingId, pollId } = req.params;
    const { status } = req.body;
    const actorId = req.user?.firebaseUid || req.body.userId;
    const actorName = req.user?.name || req.body.userName || 'Host';
    const isModerator = await checkModeratorPermission(meetingId, actorId);
    const actorRole = req.user?.role || (isModerator ? 'HOST' : 'PARTICIPANT');

    const updatedPoll = await updatePollStatus({
      meetingId,
      pollId,
      status,
      actorId,
      actorData: {
        name: actorName,
        role: actorRole,
      },
    });

    return successResponse(res, `Poll status updated to ${status}`, { poll: updatedPoll });
  } catch (error) {
    logger.error('Failed to update poll status:', error);
    return errorResponse(res, error.message || 'Failed to update poll status', 400);
  }
};

/**
 * @desc    Toggle live result visibility
 * @route   PATCH /api/polls/:meetingId/:pollId/visibility
 * @access  Host or Co-Host
 */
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

/**
 * @desc    Delete a poll
 * @route   DELETE /api/polls/:meetingId/:pollId
 * @access  Host or Co-Host
 */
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
