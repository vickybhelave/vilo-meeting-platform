import axios from 'axios';
import { STORAGE_KEYS } from '../utils/constants.js';
import { getValidatedRedirectUrl } from '../utils/urlValidator.js';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 35000,
});

// Request interceptor: Attach Firebase ID token if present
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor: Handle 401s, clear invalid session, and preserve return path to meeting
api.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear token if expired or unauthorized
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER_DATA);

        const currentPath = window.location.pathname + window.location.search;
        const validRedirect = getValidatedRedirectUrl(currentPath);

        if (validRedirect) {
          try {
            sessionStorage.setItem('vilo_redirect_url', validRedirect);
          } catch (e) {}
          window.location.href = `/login?redirect=${encodeURIComponent(validRedirect)}`;
        } else {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(
      error.response?.data?.message || error.message || 'An unexpected error occurred'
    );
  }
);

export default api;
