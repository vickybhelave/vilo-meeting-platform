import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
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
    throw new Error('Firebase Auth initialize nahi hua hai. Kripya connection check karein.');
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
      throw new Error('Google Sign-In popup band kar diya gaya. Dashboard open karne ke liye Google se sign in karein.');
    } else if (error.code === 'auth/operation-not-allowed') {
      throw new Error('Firebase Console me Google provider enabled nahi hai. Kripya Firebase Console > Authentication > Sign-in method me Google enable karein.');
    } else if (error.code === 'auth/unauthorized-domain') {
      throw new Error(`Domain (${window.location.hostname}) Firebase authorized domains me added nahi hai.`);
    } else if (error.code === 'auth/popup-blocked') {
      throw new Error('Browser popup blocker ne window block kar di. Kripya popups allow karein.');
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

export { onAuthStateChanged };
export default app;
