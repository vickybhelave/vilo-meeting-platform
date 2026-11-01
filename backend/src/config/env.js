import dotenv from 'dotenv';
dotenv.config();

import { logger } from '../utils/logger.js';

/**
 * Centralized Backend Environment & Configuration Validator
 * Validates environment variables on server startup without exposing sensitive secrets in logs.
 */
export const validateEnvironment = () => {
  const diagnostics = {
    database: 'In-Memory (Set MONGO_URI for MongoDB persistence)',
    firebase: 'Client-token verification mode (Set FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY for Admin SDK)',
    email: 'Test-stream transport (Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS for real delivery)',
    gemini: 'Disabled (Set GEMINI_API_KEY for AI summaries)',
  };

  // 1. Database Configuration
  const mongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim();
  if (mongoUri) {
    if (mongoUri.startsWith('mongodb://') || mongoUri.startsWith('mongodb+srv://')) {
      diagnostics.database = 'MongoDB URI configured';
    } else {
      logger.warn('[Env] MONGODB_URI does not start with "mongodb://" or "mongodb+srv://". Please verify your connection string.');
      diagnostics.database = 'MongoDB URI format warning';
    }
  }

  // 2. Firebase Admin Configuration
  const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();

  if (projectId && clientEmail && privateKey) {
    diagnostics.firebase = `Firebase Admin SDK configured for project: ${projectId}`;
  } else if (projectId) {
    diagnostics.firebase = `Firebase Client Verification mode for project: ${projectId}`;
  }

  // 3. Email Delivery Configuration
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || process.env.SMTP_AUTH_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();

  if (resendApiKey && resendApiKey !== 're_your_api_key_here') {
    diagnostics.email = 'Official Resend API Active';
  } else if (smtpHost && smtpUser && smtpPass) {
    diagnostics.email = `SMTP Active (${smtpUser} via ${smtpHost}:${process.env.SMTP_PORT || 587})`;
  } else if (smtpHost) {
    logger.warn('[Env] SMTP_HOST is defined, but SMTP_USER or SMTP_PASS is missing in environment variables.');
  }

  // 4. Gemini AI Configuration
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey && geminiKey.length > 10) {
    diagnostics.gemini = 'Google Gemini AI Enabled';
  }

  logger.info('[Env] Environment diagnostics: ' + JSON.stringify(diagnostics));
  return diagnostics;
};

export default validateEnvironment;
