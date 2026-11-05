import axios from 'axios';
import { STORAGE_KEYS } from '../utils/constants.js';
import { getValidatedRedirectUrl } from '../utils/urlValidator.js';
import { auth } from '../firebase.js';

export const getApiBaseUrl = () => {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (!envUrl) {
    return '/api';
  }
  const cleanUrl = envUrl.replace(/\/+$/, '');
  if (!cleanUrl.endsWith('/api')) {
    return `${cleanUrl}/api`;
  }
  return cleanUrl;
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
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

// Queue for concurrent requests awaiting token refresh
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response interceptor: Auto-refresh expired tokens silently, retry failed requests
api.interceptors.response.use(
  (response) => {
    return response.data;
  },
  async (error) => {
    const originalRequest = error.config;

    if (error.response && error.response.status === 401 && originalRequest && !originalRequest._retry) {
      // Check if user is still signed in to Firebase client
      if (typeof window !== 'undefined' && auth && auth.currentUser) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((freshToken) => {
              originalRequest.headers.Authorization = `Bearer ${freshToken}`;
              return api(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          // Request fresh unexpired token directly from Google/Firebase
          const freshToken = await auth.currentUser.getIdToken(true);
          localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, freshToken);
          originalRequest.headers.Authorization = `Bearer ${freshToken}`;
          processQueue(null, freshToken);
          isRefreshing = false;
          return api(originalRequest);
        } catch (refreshErr) {
          console.warn('[API Auth] Silent token refresh failed:', refreshErr?.message || refreshErr);
          processQueue(refreshErr, null);
          isRefreshing = false;
        }
      }

      // If no active Firebase user or refresh failed, clear session and redirect cleanly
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
