import User, { inMemoryUsers } from '../models/User.js';
import { verifyFirebaseToken } from '../config/firebase.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

export const getSuperAdminEmail = () => {
  return (process.env.SUPER_ADMIN_EMAIL || 'bhelavevicky66@gmail.com').toLowerCase().trim();
};

/**
 * Normalize and idempotently upsert user profile in MongoDB or in-memory fallback
 */
export const upsertTrustedUser = async ({ firebaseUid, email, name, profilePhoto }) => {
  const normalizedUid = String(firebaseUid || '').trim();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const displayName = String(name || '').trim() || (normalizedEmail ? normalizedEmail.split('@')[0] : 'User');
  const photo = String(profilePhoto || '').trim();

  if (!normalizedUid && !normalizedEmail) {
    throw new Error('Valid User ID or Email is required for directory registration');
  }

  const superAdminEmail = getSuperAdminEmail();
  const isSuperAdmin = Boolean(normalizedEmail && normalizedEmail === superAdminEmail);

  const { connected } = getDbStatus();

  if (connected) {
    // 1. Check if user exists by stable UID or normalized Email
    const query = [];
    if (normalizedUid) query.push({ firebaseUid: normalizedUid });
    if (normalizedEmail) query.push({ email: normalizedEmail });

    let user = null;
    try {
      user = await User.findOne({ $or: query });

      if (user) {
        if (normalizedUid && user.firebaseUid !== normalizedUid) {
          user.firebaseUid = normalizedUid;
        }
        if (displayName && user.name !== displayName) {
          user.name = displayName;
        }
        if (normalizedEmail && user.email !== normalizedEmail) {
          user.email = normalizedEmail;
        }
        if (photo && user.profilePhoto !== photo) {
          user.profilePhoto = photo;
        }

        // Authoritative role assignment
        if (isSuperAdmin) {
          user.role = 'superadmin';
        } else if (user.role === 'admin') {
          user.role = 'user'; // Deprecate regular admin
        }

        user.isOnline = true;
        user.status = 'active';
        user.lastLogin = new Date();
        if (!user.preferences) user.preferences = {};
        if (!user.preferences.privacy) user.preferences.privacy = {};
        if (!user.preferences.privacy.searchVisibility) {
          user.preferences.privacy.searchVisibility = 'public';
        }
        await user.save();
        logger.info(`Existing registered user updated in directory: ${user.email} (${user.firebaseUid}) [Role: ${user.role}]`);
        return user.toObject ? user.toObject() : user;
      }

      // 2. Insert new registered profile
      const assignedRole = isSuperAdmin ? 'superadmin' : 'user';
      user = await User.create({
        firebaseUid: normalizedUid || `gen_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: displayName,
        email: normalizedEmail,
        profilePhoto: photo,
        role: assignedRole,
        isOnline: true,
        status: 'active',
        createdAt: new Date(),
        lastLogin: new Date(),
        preferences: {
          privacy: { searchVisibility: 'public' },
        },
      });
      logger.info(`New registered user created in directory: ${user.email} (${user.firebaseUid}) [Role: ${user.role}]`);
      return user.toObject ? user.toObject() : user;
    } catch (dbErr) {
      // In case of concurrent race condition or duplicate key (code 11000)
      if (dbErr.code === 11000) {
        logger.warn(`Duplicate key notice during user upsert: ${dbErr.message}. Merging existing record...`);
        user = await User.findOne({ $or: query });
        if (user) {
          if (normalizedUid) user.firebaseUid = normalizedUid;
          if (displayName) user.name = displayName;
          if (photo) user.profilePhoto = photo;
          if (isSuperAdmin) {
            user.role = 'superadmin';
          } else if (user.role === 'admin') {
            user.role = 'user';
          }
          user.isOnline = true;
          user.lastLogin = new Date();
          await user.save();
          return user.toObject ? user.toObject() : user;
        }
      }
      throw dbErr;
    }
  }

  // In-memory fallback
  let user = null;
  for (const u of inMemoryUsers.values()) {
    if ((normalizedUid && u.firebaseUid === normalizedUid) || (normalizedEmail && u.email?.toLowerCase() === normalizedEmail)) {
      user = u;
      break;
    }
  }

  if (user) {
    if (normalizedUid) user.firebaseUid = normalizedUid;
    if (displayName) user.name = displayName;
    if (photo) user.profilePhoto = photo;
    if (isSuperAdmin) {
      user.role = 'superadmin';
    } else if (user.role === 'admin') {
      user.role = 'user';
    }
    user.isOnline = true;
    user.lastLogin = new Date();
  } else {
    const memUid = normalizedUid || `mem_${Date.now()}`;
    user = {
      _id: 'mem_' + Date.now(),
      firebaseUid: memUid,
      name: displayName,
      email: normalizedEmail,
      profilePhoto: photo,
      role: isSuperAdmin ? 'superadmin' : 'user',
      isOnline: true,
      status: 'active',
      createdAt: new Date(),
      lastLogin: new Date(),
    };
  }

  inMemoryUsers.set(user.firebaseUid, user);
  logger.info(`User synced to in-memory directory: ${user.email}`);
  return user;
};

export const syncGoogleUser = async (idToken, clientProfile = {}) => {
  // 1. Verify token with Firebase Admin
  const decoded = await verifyFirebaseToken(idToken);
  const uid = decoded.uid;
  const email = (decoded.email || clientProfile.email || '').trim().toLowerCase();
  const name = (decoded.name || clientProfile.name || (email ? email.split('@')[0] : 'Google User')).trim();
  const photo = decoded.picture || clientProfile.profilePhoto || clientProfile.photoURL || '';

  return await upsertTrustedUser({
    firebaseUid: uid,
    email,
    name,
    profilePhoto: photo,
  });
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
