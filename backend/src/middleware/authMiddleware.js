import { verifyFirebaseToken } from '../config/firebase.js';
import User, { inMemoryUsers } from '../models/User.js';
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
      user = await User.findOne({ firebaseUid: uid });
    } else {
      user = inMemoryUsers.get(uid);
    }

    if (!user) {
      // User has a valid token but hasn't completed MongoDB profile registration
      req.firebaseUser = decodedToken;
      return errorResponse(
        res,
        'User account not found in database. Please authenticate through /api/auth/google first.',
        401
      );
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
