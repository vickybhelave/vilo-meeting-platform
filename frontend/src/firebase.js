import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  onIdTokenChanged,
} from 'firebase/auth';

/**
 * Firebase Client Configuration
 * Configuration is loaded exclusively from environment variables via import.meta.env.
 * No hardcoded fallback credentials are used.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  ...(import.meta.env.VITE_FIREBASE_DATABASE_URL && {
    databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  }),
  ...(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID && {
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
  }),
};

/**
 * Indicates whether all required Firebase credentials are provided in .env
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

/**
 * Single instance Firebase App initialization
 * Ensures Firebase is initialized only once across the application lifecycle.
 */
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

/**
 * Single instance Firebase Authentication
 */
export const auth = getAuth(app);

/**
 * Google Auth Provider instance
 */
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

/**
 * Sign in strictly with Google Popup via Firebase Authentication
 * Returns { idToken, user }
 */
export const signInWithGoogle = async () => {
  if (!auth || !googleProvider) {
    throw new Error('Firebase Auth is not initialized. Please check your connection.');
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    const idToken = await result.user.getIdToken(true);
    return {
      idToken,
      user: {
        uid: result.user.uid,
        name: result.user.displayName || result.user.email?.split('@')[0] || 'Google User',
        email: result.user.email,
        profilePhoto: result.user.photoURL || '',
      },
    };
  } catch (error) {
    console.error('Firebase Google Sign-In error:', error);
    if (error.code === 'auth/popup-closed-by-user') {
      throw new Error('Google Sign-In popup was closed. Please sign in with Google to continue.');
    } else if (error.code === 'auth/operation-not-allowed') {
      throw new Error('Google provider is not enabled in Firebase Console. Please enable Google provider in Firebase Console > Authentication > Sign-in method.');
    } else if (error.code === 'auth/unauthorized-domain') {
      throw new Error(`Domain (${window.location.hostname}) is not added to Firebase authorized domains.`);
    } else if (error.code === 'auth/popup-blocked') {
      throw new Error('Browser popup blocker blocked the sign-in window. Please allow popups for this site.');
    }
    throw new Error(error.message || 'Google Sign-In failed. Please try again.');
  }
};

/**
 * Sign out current user from Firebase
 */
export const signOutFromFirebase = async () => {
  if (auth) {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Firebase signOut notice:', err.message);
    }
  }
};

export { onAuthStateChanged, onIdTokenChanged };
export default app;
