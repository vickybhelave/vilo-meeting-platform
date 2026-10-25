import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import User from '../models/User.js';
import Meeting from '../models/Meeting.js';
import Invitation from '../models/Invitation.js';
import admin from '../config/firebase.js';
import { connectDB } from '../config/db.js';
import { upsertTrustedUser } from '../services/authService.js';
import { logger } from './logger.js';

const isGenuineUser = (email, uid) => {
  if (!email || typeof email !== 'string') return false;
  const em = email.toLowerCase().trim();
  if (em.endsWith('@vilo.test') || em.endsWith('@example.com')) return false;
  if (uid && (uid.startsWith('test_') || uid.startsWith('caller_') || uid.startsWith('test-user-'))) return false;
  return true;
};

/**
 * Idempotently syncs and migrates registered users from:
 * 1. Firebase Auth (if service account credentials available)
 * 2. Existing meeting hosts, participants, and invitations
 * Ensures every genuine user has a clean profile in the User collection.
 */
export const migrateAndSyncUsers = async () => {
  await connectDB();

  logger.info('[User Migration] Starting idempotent registered user directory synchronization...');

  const stats = {
    firebaseImported: 0,
    meetingsImported: 0,
    invitationsImported: 0,
    alreadyExisted: 0,
    totalRegistered: 0,
  };

  // 1. If Firebase Admin SDK is initialized or credentials available, sync all Firebase Auth users
  if (!admin.apps || admin.apps.length === 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    let privateKey = process.env.FIREBASE_PRIVATE_KEY;
    if (privateKey) privateKey = privateKey.replace(/\\n/g, '\n');

    if (projectId && clientEmail && privateKey) {
      try {
        admin.initializeApp({
          credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
        });
      } catch (e) {
        logger.warn(`Firebase Admin init notice: ${e.message}`);
      }
    }
  }

  if (admin && admin.apps && admin.apps.length > 0) {
    try {
      logger.info('[User Migration] Fetching users from Firebase Authentication service...');
      let pageToken = undefined;
      do {
        const listUsersResult = await admin.auth().listUsers(100, pageToken);
        for (const fbUser of listUsersResult.users) {
          if (fbUser.email && isGenuineUser(fbUser.email, fbUser.uid)) {
            const beforeCount = await User.countDocuments();
            await upsertTrustedUser({
              firebaseUid: fbUser.uid,
              email: fbUser.email,
              name: fbUser.displayName || fbUser.email.split('@')[0],
              profilePhoto: fbUser.photoURL || '',
            });
            const afterCount = await User.countDocuments();
            if (afterCount > beforeCount) {
              stats.firebaseImported++;
            } else {
              stats.alreadyExisted++;
            }
          }
        }
        pageToken = listUsersResult.pageToken;
      } while (pageToken);
      logger.info(`[User Migration] Synced ${stats.firebaseImported} users from Firebase Auth.`);
    } catch (err) {
      logger.warn(`[User Migration] Firebase Auth bulk list note (requires service account): ${err.message}`);
    }
  }

  // 2. Discover users from existing Meeting records (hosts, participants, attendees)
  try {
    const meetings = await Meeting.find({}).lean();
    for (const m of meetings) {
      // Check host
      const hostEmail = m.host?.email || m.hostEmail;
      const hostUid = m.host?.userId || m.hostId;
      const hostName = m.host?.name || m.hostName || (hostEmail ? hostEmail.split('@')[0] : 'Host');
      const hostPhoto = m.host?.photo || '';

      if (hostEmail && isGenuineUser(hostEmail, hostUid)) {
        const before = await User.countDocuments();
        await upsertTrustedUser({
          firebaseUid: hostUid,
          email: hostEmail,
          name: hostName,
          profilePhoto: hostPhoto,
        });
        const after = await User.countDocuments();
        if (after > before) stats.meetingsImported++;
      }

      // Check participants
      const people = [
        ...(Array.isArray(m.participants) ? m.participants : []),
        ...(Array.isArray(m.attendees) ? m.attendees : []),
      ];

      for (const p of people) {
        const pEmail = p.email || p.userEmail;
        const pUid = p.userId || p.uid || p.firebaseUid;
        const pName = p.name || (pEmail ? pEmail.split('@')[0] : 'User');
        const pPhoto = p.photo || p.profilePhoto || '';

        if (pEmail && isGenuineUser(pEmail, pUid)) {
          const before = await User.countDocuments();
          await upsertTrustedUser({
            firebaseUid: pUid,
            email: pEmail,
            name: pName,
            profilePhoto: pPhoto,
          });
          const after = await User.countDocuments();
          if (after > before) stats.meetingsImported++;
        }
      }
    }
  } catch (err) {
    logger.warn(`[User Migration] Meeting scan note: ${err.message}`);
  }

  // 3. Discover users from Invitations (sender and receiver)
  try {
    const invitations = await Invitation.find({}).lean();
    for (const inv of invitations) {
      const recEmail = inv.receiver?.email || inv.recipientEmail || inv.email;
      const recUid = inv.receiver?.userId || inv.recipientId;
      const recName = inv.receiver?.name || inv.recipientName || (recEmail ? recEmail.split('@')[0] : 'User');
      const recPhoto = inv.receiver?.photo || '';

      if (recEmail && isGenuineUser(recEmail, recUid)) {
        const before = await User.countDocuments();
        await upsertTrustedUser({
          firebaseUid: recUid,
          email: recEmail,
          name: recName,
          profilePhoto: recPhoto,
        });
        const after = await User.countDocuments();
        if (after > before) stats.invitationsImported++;
      }

      const sndEmail = inv.sender?.email;
      const sndUid = inv.sender?.userId;
      const sndName = inv.sender?.name || (sndEmail ? sndEmail.split('@')[0] : 'User');
      const sndPhoto = inv.sender?.photo || '';

      if (sndEmail && isGenuineUser(sndEmail, sndUid)) {
        const before = await User.countDocuments();
        await upsertTrustedUser({
          firebaseUid: sndUid,
          email: sndEmail,
          name: sndName,
          profilePhoto: sndPhoto,
        });
        const after = await User.countDocuments();
        if (after > before) stats.invitationsImported++;
      }
    }
  } catch (err) {
    logger.warn(`[User Migration] Invitation scan note: ${err.message}`);
  }

  // 4. Authoritative Role Migration: Ensure Super Admin is set and legacy admin roles are removed
  try {
    const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || 'bhelavevicky66@gmail.com').toLowerCase().trim();
    if (superAdminEmail) {
      const saResult = await User.updateMany(
        { email: superAdminEmail },
        { $set: { role: 'superadmin' } }
      );
      if (saResult.modifiedCount > 0) {
        logger.info(`[User Migration] Granted 'superadmin' role to designated Super Admin: ${superAdminEmail}`);
      }
    }

    // Safely migrate any remaining legacy 'admin' accounts to 'user' (never superadmin)
    const legacyResult = await User.updateMany(
      { role: 'admin', email: { $ne: superAdminEmail } },
      { $set: { role: 'user' } }
    );
    if (legacyResult.modifiedCount > 0) {
      logger.info(`[User Migration] Migrated ${legacyResult.modifiedCount} legacy 'admin' accounts to 'user'`);
    }
  } catch (roleErr) {
    logger.warn(`[User Migration] Role migration note: ${roleErr.message}`);
  }

  stats.totalRegistered = await User.countDocuments();
  logger.info(`[User Migration] Completed successfully. Total registered users in directory: ${stats.totalRegistered}`);
  return stats;
};

// If run directly from CLI
if (process.argv[1] && process.argv[1].endsWith('migrateUsers.js')) {
  migrateAndSyncUsers()
    .then((stats) => {
      console.log('\n========================================');
      console.log('USER DIRECTORY MIGRATION RESULTS');
      console.log('========================================');
      console.log('Firebase Users Imported:', stats.firebaseImported);
      console.log('Meeting Users Imported: ', stats.meetingsImported);
      console.log('Invitation Users Imported:', stats.invitationsImported);
      console.log('Total Registered in DB: ', stats.totalRegistered);
      console.log('========================================\n');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[User Migration Failed]', err);
      process.exit(1);
    });
}
