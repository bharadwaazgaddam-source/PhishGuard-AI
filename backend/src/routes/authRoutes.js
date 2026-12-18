import { Router } from 'express';
import rateLimit from 'express-rate-limit';

/**
 * Create `/api/v1/auth` router with strict Origin validation on state-changing
 * POST endpoints and dedicated auth rate limiting.
 */
export function createAuthRouter({
  authController,
  authenticate,
  originGuard,
  rateLimitWindowMs = 900000,
  authRateLimitMax = 15,
}) {
  const router = Router();

  const authLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    max: authRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        status: 429,
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts, please try again later.',
        details: null,
      });
    },
  });

  router.post('/register', authLimiter, originGuard, authController.register);
  router.post('/login', authLimiter, originGuard, authController.login);
  router.post('/logout', originGuard, authController.logout);
  router.get('/me', authenticate, authController.me);

  return router;
}
