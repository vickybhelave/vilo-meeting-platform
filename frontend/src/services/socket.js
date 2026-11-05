import { io } from 'socket.io-client';
import { STORAGE_KEYS } from '../utils/constants.js';

let socketInstance = null;

export const getSocketUrl = () => {
  // 1. Explicit socket URL
  if (import.meta.env.VITE_SOCKET_URL && import.meta.env.VITE_SOCKET_URL.trim()) {
    return import.meta.env.VITE_SOCKET_URL.trim().replace(/\/+$/, '');
  }
  // 2. Infer from VITE_API_URL if configured
  if (import.meta.env.VITE_API_URL && import.meta.env.VITE_API_URL.trim()) {
    const cleanApi = import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '');
    if (cleanApi.startsWith('http')) {
      return cleanApi.replace(/\/api\/?$/, '');
    }
  }
  // 3. Fallback: if running on vercel.app or cloud, default to known production backend URL
  if (typeof window !== 'undefined') {
    if (window.location.hostname.includes('vercel.app')) {
      return 'https://vilo-meeting-platform.onrender.com';
    }
    return window.location.origin;
  }
  return 'http://localhost:5000';
};

export const getSocket = () => {
  if (!socketInstance) {
    const socketUrl = getSocketUrl();

    const token = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;

    socketInstance = io(socketUrl, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
      transports: ['websocket', 'polling'],
      auth: {
        token,
      },
    });

    socketInstance.on('connect', () => {
      console.log('[Socket] Connected to signaling server:', socketInstance.id);
    });

    socketInstance.on('connect_error', (err) => {
      console.warn('[Socket] Connection notice:', err.message);
    });

    socketInstance.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
    });
  }

  return socketInstance;
};

export const connectSocket = () => {
  const socket = getSocket();
  const token = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;
  if (token) {
    socket.auth = { token };
  }
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socketInstance && socketInstance.connected) {
    socketInstance.disconnect();
  }
};
