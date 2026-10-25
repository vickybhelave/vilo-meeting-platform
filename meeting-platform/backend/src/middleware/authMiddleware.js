import { verifyFirebaseToken } from '../config/firebase.js';
import User, { inMemoryUsers } from '../models/User.js';
import { upsertTrustedUser, getSuperAdminEmail } from '../services/authService.js';
import { errorResponse } from '../utils/apiResponse.js';
import { getDbStatus } from '../config/db.js';

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return errorResponse(res, 'Access denied. No token provided.', 401);
  }

  try {
    const decodedToken = await verifyFirebaseToken(token);
    const { uid, email } = decodedToken;

    let user = null;
    const { connected } = getDbStatus();

    if (connected) {
      user = await User.findOne({
        $or: [{ firebaseUid: uid }, { email: (email || '').toLowerCase().trim() }],
      });
    } else {
      for (const u of inMemoryUsers.values()) {
        if (u.firebaseUid === uid || (email && u.email?.toLowerCase() === email.toLowerCase().trim())) {
          user = u;
          break;
        }
      }
    }

    if (!user) {
      // Auto-provision registered user in directory using trusted Firebase token identity
      user = await upsertTrustedUser({
        firebaseUid: uid,
        email: decodedToken.email,
        name: decodedToken.name,
        profilePhoto: decodedToken.picture,
      });
    } else {
      // Ensure role synchronization: Super Admin assignment and removal of deprecated admin role
      const superAdminEmail = getSuperAdminEmail();
      const isSuperAdmin = Boolean(user.email && user.email.toLowerCase().trim() === superAdminEmail);

      if (isSuperAdmin && user.role !== 'superadmin') {
        user.role = 'superadmin';
        if (connected) {
          await User.updateOne({ _id: user._id }, { $set: { role: 'superadmin' } });
        }
      } else if (!isSuperAdmin && user.role === 'admin') {
        user.role = 'user';
        if (connected) {
          await User.updateOne({ _id: user._id }, { $set: { role: 'user' } });
        }
      }
    }

    req.user = user;
    req.firebaseUid = uid;
    next();
  } catch (error) {
    return errorResponse(
      res,
      `Authentication failed: ${error.message || 'Invalid or expired token'}`,
      401
    );
  }
};

/**
 * Authorize only genuine Super Admin accounts
 */
export const requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'superadmin') {
    return errorResponse(res, 'Access denied. Super Admin privileges required.', 403);
  }
  next();
};
