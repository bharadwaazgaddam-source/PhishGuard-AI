import { AppError } from '../middleware/errorHandler.js';

/**
 * Strict Origin validation middleware for cookie-authenticated state-changing endpoints
 * (POST /auth/register, POST /auth/login, POST /auth/logout).
 *
 * Rejects missing, malformed, or untrusted Origin headers against the validated
 * M6 CORS allowlist to mitigate cross-site request forgery (CSRF).
 *
 * @param {string[]} allowedOrigins
 */
export function createOriginGuard(allowedOrigins = []) {
  const allowlist = new Set(allowedOrigins);

  return function originGuard(req, _res, next) {
    const rawOrigin = req.headers?.origin;

    if (typeof rawOrigin !== 'string' || !rawOrigin.trim()) {
      return next(
        new AppError(
          403,
          'ORIGIN_REQUIRED',
          'Missing Origin header on state-changing authentication request.',
        ),
      );
    }

    let normalizedOrigin;
    try {
      const parsed = new URL(rawOrigin.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Invalid protocol');
      }
      normalizedOrigin = parsed.origin;
    } catch {
      return next(
        new AppError(
          403,
          'INVALID_ORIGIN',
          'Malformed Origin header on authentication request.',
        ),
      );
    }

    if (!allowlist.has(normalizedOrigin)) {
      return next(
        new AppError(
          403,
          'ORIGIN_NOT_ALLOWED',
          'Origin is not allowed for authentication requests.',
        ),
      );
    }

    return next();
  };
}
