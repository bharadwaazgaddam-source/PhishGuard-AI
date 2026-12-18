import jwt from 'jsonwebtoken';
import User, { toSafeUser } from '../models/User.js';
import { AUTH_COOKIE_NAME, parseCookies } from '../utils/cookies.js';
import { AppError } from './errorHandler.js';

/**
 * Create JWT cookie authentication middleware.
 * Verifies the HTTP-only cookie, loads the user from MongoDB, and attaches `req.user`.
 */
export function createAuthMiddleware({
  jwtSecret,
  findUserById = (id) => User.findById(id),
} = {}) {
  return async function authenticate(req, _res, next) {
    if (!jwtSecret) {
      return next(
        new AppError(
          503,
          'AUTH_NOT_CONFIGURED',
          'Authentication service is not configured.',
        ),
      );
    }

    const cookies = parseCookies(req.headers?.cookie);
    const token = cookies[AUTH_COOKIE_NAME];

    if (!token) {
      return next(
        new AppError(401, 'AUTH_REQUIRED', 'Authentication required.'),
      );
    }

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      return next(
        new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication session.'),
      );
    }

    if (!payload || typeof payload !== 'object' || !payload.sub) {
      return next(
        new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication session.'),
      );
    }

    try {
      const user = await findUserById(payload.sub);
      if (!user) {
        return next(
          new AppError(401, 'INVALID_SESSION', 'Authentication session is no longer valid.'),
        );
      }
      req.user = toSafeUser(user);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Role-based authorization middleware.
 * Must run after `authenticate` middleware.
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return function authorizeRole(req, _res, next) {
    if (!req.user) {
      return next(
        new AppError(401, 'AUTH_REQUIRED', 'Authentication required.'),
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.',
        ),
      );
    }

    return next();
  };
}
