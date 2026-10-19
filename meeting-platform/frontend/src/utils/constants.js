export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const USER_STATUSES = {
  ACTIVE: 'active',
  BUSY: 'busy',
  AWAY: 'away',
  INACTIVE: 'inactive',
};

export const MEETING_STATUSES = {
  UPCOMING: 'upcoming',
  ONGOING: 'ongoing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'meetflow_auth_token',
  USER_DATA: 'meetflow_user',
};
