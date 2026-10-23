import api from './api.js';

export const analyticsService = {
  /**
   * Get overview metric cards with trends
   */
  async getOverview({ startDate, endDate, timeframe = '30d', role = 'all' } = {}) {
    const params = { timeframe, role };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    const res = await api.get('/analytics/overview', { params });
    return res?.data;
  },

  /**
   * Get time-series trend data for charts
   */
  async getTrends({ startDate, endDate, timeframe = '30d', role = 'all' } = {}) {
    const params = { timeframe, role };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    const res = await api.get('/analytics/trends', { params });
    return res?.data;
  },

  /**
   * Get poll participation analytics
   */
  async getPolls({ startDate, endDate, timeframe = '30d', role = 'all' } = {}) {
    const params = { timeframe, role };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    const res = await api.get('/analytics/polls', { params });
    return res?.data;
  },

  /**
   * Get detailed paginated meeting analytics table
   */
  async getMeetingsTable({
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
  } = {}) {
    const params = {
      timeframe,
      role,
      search,
      status,
      sortBy,
      sortOrder,
      page,
      limit,
    };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    const res = await api.get('/analytics/meetings', { params });
    return res?.data;
  },

  /**
   * Get single meeting detailed analytics
   */
  async getMeetingDetails(meetingId) {
    const res = await api.get(`/analytics/meetings/${meetingId}`);
    return res?.data?.meeting;
  },
};

export default analyticsService;
