import { Router } from 'express';
import rateLimit from 'express-rate-limit';

export function createChatRouter({
  chatController,
  authenticate,
  originGuard,
  rateLimitWindowMs = 900000,
  aiRateLimitMax = 20,
}) {
  const router = Router();

  const aiLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    max: aiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        status: 429,
        code: 'AI_RATE_LIMIT_EXCEEDED',
        message: 'Too many AI requests, please try again later.',
        details: null,
      });
    },
  });

  router.use(authenticate);
  router.post('/', aiLimiter, originGuard, chatController.chat);

  return router;
}
