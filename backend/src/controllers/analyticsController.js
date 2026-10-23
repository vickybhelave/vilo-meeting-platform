import {
  getAnalyticsOverview,
  getTimeSeriesAnalytics,
  getPollAnalyticsData,
  getMeetingAnalyticsTable,
  getMeetingDetailedAnalytics,
} from '../services/analyticsService.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

/**
 * @desc    Get Analytics Overview metrics & previous-period comparison
 * @route   GET /api/analytics/overview
 * @access  Private
 */
export const getOverview = async (req, res) => {
  try {
    const userId = req.user?.firebaseUid || req.firebaseUid;
    const userEmail = req.user?.email || '';
    const { startDate, endDate, timeframe = '30d', role = 'all' } = req.query;

    const data = await getAnalyticsOverview({
      userId,
      userEmail,
      startDate,
      endDate,
      timeframe,
      role,
    });

    return successResponse(res, 'Analytics overview retrieved', data);
  } catch (error) {
    logger.error('Error fetching analytics overview:', error);
    return errorResponse(res, error.message || 'Failed to retrieve analytics overview', 500);
  }
};

/**
 * @desc    Get time-series trends (weekly, monthly, daily)
 * @route   GET /api/analytics/trends
 * @access  Private
 */
export const getTrends = async (req, res) => {
  try {
    const userId = req.user?.firebaseUid || req.firebaseUid;
    const userEmail = req.user?.email || '';
    const { startDate, endDate, timeframe = '30d', role = 'all' } = req.query;

    const data = await getTimeSeriesAnalytics({
      userId,
      userEmail,
      startDate,
      endDate,
      timeframe,
      role,
    });

    return successResponse(res, 'Analytics trends retrieved', data);
  } catch (error) {
    logger.error('Error fetching analytics trends:', error);
    return errorResponse(res, error.message || 'Failed to retrieve analytics trends', 500);
  }
};

/**
 * @desc    Get Poll participation analytics & leaderboard
 * @route   GET /api/analytics/polls
 * @access  Private
 */
export const getPollAnalytics = async (req, res) => {
  try {
    const userId = req.user?.firebaseUid || req.firebaseUid;
    const userEmail = req.user?.email || '';
    const { startDate, endDate, timeframe = '30d', role = 'all' } = req.query;

    const data = await getPollAnalyticsData({
      userId,
      userEmail,
      startDate,
      endDate,
      timeframe,
      role,
    });

    return successResponse(res, 'Poll analytics retrieved', data);
  } catch (error) {
    logger.error('Error fetching poll analytics:', error);
    return errorResponse(res, error.message || 'Failed to retrieve poll analytics', 500);
  }
};

/**
 * @desc    Get detailed paginated meeting analytics table
 * @route   GET /api/analytics/meetings
 * @access  Private
 */
export const getMeetingsTable = async (req, res) => {
  try {
    const userId = req.user?.firebaseUid || req.firebaseUid;
    const userEmail = req.user?.email || '';
    const {
      startDate,
      endDate,
      timeframe = '30d',
      role = 'all',
      search = '',
      status = 'all',
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      limit = 10,
    } = req.query;

    const data = await getMeetingAnalyticsTable({
      userId,
      userEmail,
      startDate,
      endDate,
      timeframe,
      role,
      search,
      status,
      sortBy,
      sortOrder,
      page,
      limit,
    });

    return successResponse(res, 'Meeting analytics table retrieved', data);
  } catch (error) {
    logger.error('Error fetching meeting analytics table:', error);
    return errorResponse(res, error.message || 'Failed to retrieve meeting analytics table', 500);
  }
};

/**
 * @desc    Get detailed analytics for a single meeting
 * @route   GET /api/analytics/meetings/:meetingId
 * @access  Private
 */
export const getMeetingDetails = async (req, res) => {
  try {
    const userId = req.user?.firebaseUid || req.firebaseUid;
    const userEmail = req.user?.email || '';
    const { meetingId } = req.params;

    const data = await getMeetingDetailedAnalytics(meetingId, userId, userEmail);
    return successResponse(res, 'Meeting detailed analytics retrieved', data);
  } catch (error) {
    logger.error('Error fetching meeting detailed analytics:', error);
    const statusCode = error.statusCode || 500;
    return errorResponse(res, error.message || 'Failed to retrieve meeting details', statusCode);
  }
};

