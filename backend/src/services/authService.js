import User, { inMemoryUsers } from '../models/User.js';
import { verifyFirebaseToken } from '../config/firebase.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

export const syncGoogleUser = async (idToken, clientProfile = {}) => {
  // 1. Verify token with Firebase Admin
  const decoded = await verifyFirebaseToken(idToken);
  const uid = decoded.uid;
  const email = decoded.email || clientProfile.email || 'user@example.com';
  const name = decoded.name || clientProfile.name || email.split('@')[0];
  const photo = decoded.picture || clientProfile.profilePhoto || clientProfile.photoURL || '';

  const { connected } = getDbStatus();

  let user = null;

  if (connected) {
    // 2. Find or create/update in MongoDB
    user = await User.findOne({ firebaseUid: uid });

    if (user) {
      user.name = name || user.name;
      user.profilePhoto = photo || user.profilePhoto;
      user.isOnline = true;
      user.lastLogin = new Date();
      await user.save();
      logger.info(`Existing MongoDB user updated: ${user.email} (${user.firebaseUid})`);
    } else {
      user = await User.create({
        firebaseUid: uid,
        name,
        email,
        profilePhoto: photo,
        role: 'user',
        isOnline: true,
        status: 'active',
        createdAt: new Date(),
        lastLogin: new Date(),
      });
      logger.info(`New MongoDB user created: ${user.email} (${user.firebaseUid})`);
    }
    return user.toObject();
  } else {
    // In-memory fallback if MongoDB connection is pending or in preview environment
    if (inMemoryUsers.has(uid)) {
      user = inMemoryUsers.get(uid);
      user.name = name || user.name;
      user.profilePhoto = photo || user.profilePhoto;
      user.isOnline = true;
      user.lastLogin = new Date();
    } else {
      user = {
        _id: 'mem_' + Date.now(),
        firebaseUid: uid,
        name,
        email,
        profilePhoto: photo,
        role: 'user',
        isOnline: true,
        status: 'active',
        createdAt: new Date(),
        lastLogin: new Date(),
      };
    }
    inMemoryUsers.set(uid, user);
    logger.info(`User synced to in-memory store: ${user.email}`);
    return user;
  }
};

export const getUserById = async (firebaseUid) => {
  const { connected } = getDbStatus();
  if (connected) {
    return await User.findOne({ firebaseUid }).lean();
  }
  return inMemoryUsers.get(firebaseUid) || null;
};

export const updateUserOnlineStatus = async (firebaseUid, isOnline, status = null) => {
  const { connected } = getDbStatus();
  if (connected) {
    const update = { isOnline };
    if (status) update.status = status;
    return await User.findOneAndUpdate({ firebaseUid }, { $set: update }, { new: true }).lean();
  }

  const user = inMemoryUsers.get(firebaseUid);
  if (user) {
    user.isOnline = isOnline;
    if (status) user.status = status;
    inMemoryUsers.set(firebaseUid, user);
    return user;
  }
  return null;
};
