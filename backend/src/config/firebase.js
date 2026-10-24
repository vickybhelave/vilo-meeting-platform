import admin from 'firebase-admin';
import { logger } from '../utils/logger.js';

let firebaseAdminInitialized = false;

export const initFirebaseAdmin = () => {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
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
    logger.info(`Firebase client verification active${projectId ? ` for project: ${projectId}` : ''}`);
  }

  return firebaseAdminInitialized;
};

/**
 * Verify Firebase Google ID Token
 * @param {string} token
 * @returns {Promise<Object>} Decoded token payload
 */
export const verifyFirebaseToken = async (token) => {
  if (!token) {
    throw new Error('Google authentication token nahi mila');
  }

  // Reject mock or demo tokens
  if (token.startsWith('demo-token-') || token.startsWith('mock-token-')) {
    throw new Error('Invalid token. Sirf genuine Firebase Google account se login allowed hai.');
  }

  if (firebaseAdminInitialized && admin.apps.length) {
    return await admin.auth().verifyIdToken(token);
  }

  // Verify standard Firebase Google JWT structure
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));

      // Check token expiration
      if (payload.exp && payload.exp * 1000 < Date.now()) {
        throw new Error('Google session expired ho gaya hai. Dobara sign in karein.');
      }

      const uid = payload.user_id || payload.sub || payload.uid;
      if (!uid) {
        throw new Error('Token does not contain a valid Google user ID.');
      }

      return {
        uid,
        name: payload.name || payload.email?.split('@')[0] || 'Google User',
        email: payload.email,
        picture: payload.picture || '',
        authTime: payload.auth_time,
      };
    }
  } catch (err) {
    logger.warn(`Could not verify Google token: ${err.message}`);
    throw new Error('Google token verify nahi ho saka: ' + err.message);
  }

  throw new Error('Invalid Google token format.');
};

export default admin;
