import admin from 'firebase-admin';
import { logger } from '../utils/logger.js';

let firebaseAdminInitialized = false;

export const initFirebaseAdmin = () => {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (privateKey) {
    // Handle escaped newlines in environment variable strings
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  if (projectId && clientEmail && privateKey) {
    try {
      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        });
      }
      firebaseAdminInitialized = true;
      logger.info(`Firebase Admin SDK initialized successfully for project: ${projectId}`);
    } catch (err) {
      logger.error(`Failed to initialize Firebase Admin SDK: ${err.message}`);
    }
  } else {
    logger.warn('Firebase Admin credentials not fully configured in environment. Running in dev-verification mode.');
  }

  return firebaseAdminInitialized;
};

/**
 * Verify Firebase ID Token
 * @param {string} token
 * @returns {Promise<Object>} Decoded token payload
 */
export const verifyFirebaseToken = async (token) => {
  if (!token) {
    throw new Error('No token provided');
  }

  if (firebaseAdminInitialized && admin.apps.length) {
    return await admin.auth().verifyIdToken(token);
  }

  // Fallback verification for development/preview when credentials are not yet entered
  // Checks if token is a standard JWT structure or preview demo token
  if (token.startsWith('demo-token-') || token.startsWith('mock-token-')) {
    try {
      const payloadString = Buffer.from(token.split('-')[2] || '', 'base64').toString('utf-8');
      const payload = JSON.parse(payloadString);
      return {
        uid: payload.uid || 'demo-uid-12345',
        name: payload.name || 'Demo User',
        email: payload.email || 'user@example.com',
        picture: payload.picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      };
    } catch (e) {
      return {
        uid: 'demo-uid-' + Date.now(),
        name: 'Alex Johnson',
        email: 'alex.johnson@example.com',
        picture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      };
    }
  }

  // Attempt standard JWT decode without secret verification if Admin SDK not initialized
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
      return {
        uid: payload.user_id || payload.sub || payload.uid,
        name: payload.name || payload.email?.split('@')[0] || 'User',
        email: payload.email,
        picture: payload.picture || '',
      };
    }
  } catch (err) {
    logger.warn(`Could not parse token in dev mode: ${err.message}`);
  }

  throw new Error('Firebase Admin SDK is not initialized and token is invalid.');
};

export default admin;
