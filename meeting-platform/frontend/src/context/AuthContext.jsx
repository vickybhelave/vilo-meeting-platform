import React, { createContext, useState, useEffect, useCallback } from 'react';
import { signInWithGoogle, signOutFromFirebase } from '../services/firebase.js';
import { authService } from '../services/authService.js';
import { STORAGE_KEYS } from '../utils/constants.js';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const cached = localStorage.getItem(STORAGE_KEYS.USER_DATA);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) || null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Initialize auth state on app load
  useEffect(() => {
    const initializeAuth = async () => {
      const storedToken = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
      if (storedToken) {
        try {
          const freshUser = await authService.getCurrentUser();
          if (freshUser) {
            setUser(freshUser);
            localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(freshUser));
          }
        } catch (err) {
          console.warn('Session expired or server unavailable:', err);
          // If token fails verification, reset session
          if (err?.includes?.('401') || err?.includes?.('denied')) {
            localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
            localStorage.removeItem(STORAGE_KEYS.USER_DATA);
            setUser(null);
            setToken(null);
          }
        }
      }
      setLoading(false);
    };

    initializeAuth();
  }, []);

  /**
   * Handle Google Sign-In flow:
   * 1. Firebase signs in user with Google popup
   * 2. Obtain Firebase ID token
   * 3. Send token to backend /api/auth/google
   * 4. Backend verifies token with Firebase Admin & creates/updates MongoDB user
   * 5. Save state & token to localStorage
   */
  const handleGoogleSignIn = useCallback(async () => {
    setLoading(true);
    setAuthError(null);

    try {
      // Step 1: Firebase Google Authentication
      const { idToken, user: firebaseUser } = await signInWithGoogle();

      // Step 2 & 3: Exchange ID token with backend API
      const syncResult = await authService.loginWithGoogleToken(idToken, firebaseUser);
      const syncedUser = syncResult.user;

      // Step 4: Persist in browser state & storage
      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
      localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(syncedUser));

      setToken(idToken);
      setUser(syncedUser);
      setLoading(false);
      return syncedUser;
    } catch (err) {
      console.error('Google login error:', err);
      const errorMsg = typeof err === 'string' ? err : err.message || 'Failed to sign in with Google';
      setAuthError(errorMsg);
      setLoading(false);
      throw new Error(errorMsg);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setLoading(true);
    try {
      await authService.logout();
      await signOutFromFirebase();
    } catch (err) {
      console.warn('Logout notice:', err);
    } finally {
      localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_DATA);
      setUser(null);
      setToken(null);
      setLoading(false);
    }
  }, []);

  const updateProfile = useCallback(async (data) => {
    try {
      const updated = await authService.updateProfile(data);
      setUser(updated);
      localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(updated));
      return updated;
    } catch (err) {
      throw err;
    }
  }, []);

  const updateStatus = useCallback(async (status) => {
    try {
      const updated = await authService.updateStatus(status);
      setUser(updated);
      localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(updated));
      return updated;
    } catch (err) {
      throw err;
    }
  }, []);

  const value = {
    user,
    token,
    loading,
    authError,
    isAuthenticated: Boolean(user && token),
    loginWithGoogle: handleGoogleSignIn,
    logout: handleLogout,
    updateProfile,
    updateStatus,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
