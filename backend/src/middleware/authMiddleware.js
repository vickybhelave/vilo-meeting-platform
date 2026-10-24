import { verifyFirebaseToken } from '../config/firebase.js';
import User, { inMemoryUsers } from '../models/User.js';
import { upsertTrustedUser } from '../services/authService.js';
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
