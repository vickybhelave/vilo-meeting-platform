import React, { createContext, useState, useEffect, useCallback } from 'react';
import {
  auth,
  signInWithGoogle,
  signOutFromFirebase,
  onAuthStateChanged,
  onIdTokenChanged,
} from '../firebase.js';
import { authService } from '../services/authService.js';
import { STORAGE_KEYS } from '../utils/constants.js';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const cached = localStorage.getItem(STORAGE_KEYS.USER_DATA);
      return cached ? JSON.parse(cached) : null;
    } catch (e) {
      return null;
    }
  });
  const [token, setToken] = useState(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) || null;
  });
  const [loading, setLoading] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
  });
  const [authError, setAuthError] = useState(null);
  const [isProfileSynced, setIsProfileSynced] = useState(false);

  /**
   * Idempotently sync user profile with backend with retry backoff
   */
  const syncWithBackend = useCallback(async (idToken, profile, maxRetries = 3) => {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const syncResult = await authService.loginWithGoogleToken(idToken, profile);
        const rawUser = syncResult?.user || syncResult?.data?.user || syncResult;
        if (rawUser && (rawUser.email || rawUser.firebaseUid)) {
          const photo = rawUser.profilePhoto || rawUser.photoURL || rawUser.photo || profile.profilePhoto || '';
          const syncedUser = {
            ...rawUser,
            profilePhoto: photo,
            photoURL: photo,
            photo,
          };
          localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
          localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(syncedUser));
          setUser(syncedUser);
          setToken(idToken);
          setIsProfileSynced(true);
          return syncedUser;
        }
      } catch (err) {
        lastError = err;
        console.warn(`[Profile Sync] Attempt ${attempt}/${maxRetries} failed:`, err.message || err);
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, attempt * 1000));
        }
      }
    }

    // Fallback if all retries fail: do not lock user out, but flag unsynced
    setIsProfileSynced(false);
    return null;
  }, []);

  // Synchronize directly with Firebase Auth state
  useEffect(() => {
    // Clear any previous mock/sandbox demo tokens
    const cachedToken = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    if (cachedToken && (cachedToken.startsWith('demo-token-') || cachedToken.startsWith('mock-token-'))) {
      localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_DATA);
    }

    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const photo = firebaseUser.photoURL || firebaseUser.profilePhoto || '';
        const clientProfile = {
          uid: firebaseUser.uid,
          firebaseUid: firebaseUser.uid,
          name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Google User',
          email: firebaseUser.email?.toLowerCase().trim(),
          profilePhoto: photo,
          photoURL: photo,
          photo,
        };

        try {
          const idToken = await firebaseUser.getIdToken();
          localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
          setUser((prev) => (prev ? { ...prev, ...clientProfile } : clientProfile));
          setToken(idToken);

          // Synchronize profile with backend with retry
          const synced = await syncWithBackend(idToken, clientProfile, 3);
          if (synced) {
            setUser(synced);
          }
        } catch (err) {
          console.warn('[Auth] Token retrieval error:', err);
        }
      } else {
        // No Firebase user is signed in - Dashboard remains strictly locked
        setUser(null);
        setToken(null);
        setIsProfileSynced(false);
        localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER_DATA);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [syncWithBackend]);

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
      const photo = firebaseUser.photoURL || firebaseUser.profilePhoto || '';
      const clientProfile = {
        uid: firebaseUser.uid,
        firebaseUid: firebaseUser.uid,
        name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Google User',
        email: firebaseUser.email?.toLowerCase().trim(),
        profilePhoto: photo,
        photoURL: photo,
        photo,
      };

      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, idToken);
      localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(clientProfile));
      setToken(idToken);
      setUser(clientProfile);

      // Step 3: Synchronize profile with backend with retry
      const syncedUser = await syncWithBackend(idToken, clientProfile, 3);
      setLoading(false);
      return syncedUser || clientProfile;
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      const errorMsg = typeof err === 'string' ? err : err.message || 'Google Authentication failed';
      setAuthError(errorMsg);
      setLoading(false);
      throw new Error(errorMsg);
    }
  }, [syncWithBackend]);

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
    isProfileSynced,
    syncProfile: syncWithBackend,
    loginWithGoogle: handleGoogleSignIn,
    logout: handleLogout,
    updateProfile,
    updateStatus,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
