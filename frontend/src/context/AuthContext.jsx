import React, { createContext, useState, useEffect, useCallback } from 'react';
import {
  auth,
  signInWithGoogle,
  signOutFromFirebase,
  onAuthStateChanged,
} from '../services/firebase.js';
import { authService } from '../services/authService.js';
import { STORAGE_KEYS } from '../utils/constants.js';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Synchronize directly with Firebase Auth state
  useEffect(() => {
    // Clear any previous mock/sandbox demo tokens
    const cachedToken = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    if (cachedToken && (cachedToken.startsWith('demo-token-') || cachedToken.startsWith('mock-token-'))) {
      localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_DATA);
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          const clientProfile = {
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Google User',
            email: firebaseUser.email,
            profilePhoto: firebaseUser.photoURL || '',
          };

          // Sync user with backend API
          const syncResult = await authService.loginWithGoogleToken(idToken, clientProfile);
          const syncedUser = syncResult.user || clientProfile;

          localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
          localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(syncedUser));

          setUser(syncedUser);
          setToken(idToken);
        } catch (err) {
          console.warn('Firebase user sync notice:', err);
          // If backend sync failed, still use verified Firebase client profile
          const clientProfile = {
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Google User',
            email: firebaseUser.email,
            profilePhoto: firebaseUser.photoURL || '',
          };
          const idToken = await firebaseUser.getIdToken();
          localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
          localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(clientProfile));
          setUser(clientProfile);
          setToken(idToken);
        }
      } else {
        // No Firebase user is signed in - Dashboard remains strictly locked
        setUser(null);
        setToken(null);
        localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER_DATA);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  /**
   * Handle Google Sign-In:
   * Firebase popup -> obtain Google ID token -> sync with backend -> open dashboard
   */
  const handleGoogleSignIn = useCallback(async () => {
    setLoading(true);
    setAuthError(null);

    try {
      // Step 1: Firebase Google Authentication popup
      const { idToken, user: firebaseUser } = await signInWithGoogle();

      // Step 2: Exchange ID token with backend
      let syncedUser = firebaseUser;
      try {
        const syncResult = await authService.loginWithGoogleToken(idToken, firebaseUser);
        if (syncResult?.user) {
          syncedUser = syncResult.user;
        }
      } catch (backendErr) {
        console.warn('Backend sync warning:', backendErr);
      }

      // Step 3: Persist session
      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
      localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(syncedUser));

      setToken(idToken);
      setUser(syncedUser);
      setLoading(false);
      return syncedUser;
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      const errorMsg = typeof err === 'string' ? err : err.message || 'Google Authentication failed';
      setAuthError(errorMsg);
      setLoading(false);
      throw new Error(errorMsg);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setLoading(true);
    try {
      await authService.logout();
    } catch (err) {
      console.warn('Backend logout notice:', err);
    }

    try {
      await signOutFromFirebase();
    } catch (err) {
      console.warn('Firebase logout notice:', err);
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

export default AuthContext;
