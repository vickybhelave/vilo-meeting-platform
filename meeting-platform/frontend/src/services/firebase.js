import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId
);

let app = null;
let auth = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({
      prompt: 'select_account',
    });
  } catch (err) {
    console.warn('Firebase initialization notice:', err.message);
  }
}

/**
 * Sign in with Google Popup via Firebase Authentication
 * Returns { idToken, user }
 */
export const signInWithGoogle = async () => {
  if (isFirebaseConfigured && auth && googleProvider) {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken(true);
      return {
        idToken,
        user: {
          uid: result.user.uid,
          name: result.user.displayName || 'Google User',
          email: result.user.email,
          profilePhoto: result.user.photoURL || '',
        },
      };
    } catch (error) {
      console.error('Firebase Google Sign-In error:', error);
      throw error;
    }
  }

  // Developer / sandbox fallback when Firebase credentials are not yet populated in .env
  console.info('Using development Google Auth flow (configure frontend/.env for production Firebase)');
  await new Promise((resolve) => setTimeout(resolve, 600)); // simulate auth latency

  const mockPayload = {
    uid: 'google-user-' + Math.floor(100000 + Math.random() * 900000),
    name: 'Alex Rivera',
    email: 'alex.rivera@gmail.com',
    picture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
  };

  const encodedPayload = btoa(JSON.stringify(mockPayload));
  const demoToken = `demo-token-${encodedPayload}`;

  return {
    idToken: demoToken,
    user: {
      uid: mockPayload.uid,
      name: mockPayload.name,
      email: mockPayload.email,
      profilePhoto: mockPayload.picture,
    },
  };
};

export const signOutFromFirebase = async () => {
  if (isFirebaseConfigured && auth) {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Firebase signOut notice:', err.message);
    }
  }
};

export { auth, googleProvider };
