import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAWbj--Kqow2ZMqS7awIyHR4us7N_20tXE',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'vicky-cf645.firebaseapp.com',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || 'https://vicky-cf645-default-rtdb.firebaseio.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'vicky-cf645',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'vicky-cf645.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '48152046238',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:48152046238:web:90d1e7baed7b9995c8298f',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-5EBPB81261',
};

export const isFirebaseConfigured = true;

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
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

export const signOutFromFirebase = async () => {
  if (auth) {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Firebase signOut notice:', err.message);
    }
  }
};

export { app, auth, googleProvider, onAuthStateChanged };
