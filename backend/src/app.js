import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createAuthController } from './controllers/authController.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createOriginGuard } from './middleware/originGuard.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createAuthService } from './services/authService.js';

/**
 * Build and configure the Express application without starting the HTTP listener.
 */
export function createApp({
  corsOrigins = ['http://localhost:5173'],
  jsonLimit = '100kb',
  rateLimitWindowMs = 900000,
  rateLimitMax = 100,
  authRateLimitMax = 15,
  jwtSecret,
  jwtExpiresIn = '1d',
  isProduction = false,
  userRepository,
  checkDbStatus,
  registerExtraRoutes = null,
} = {}) {
  const app = express();
  const allowedOrigins = new Set(corsOrigins);

  app.disable('x-powered-by');
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(
          new AppError(403, 'CORS_ORIGIN_DENIED', 'Origin is not allowed by CORS policy.'),
        );
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: jsonLimit }));

  const apiLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    max: rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        status: 429,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later.',
        details: null,
      });
    },
  });

  const authService = createAuthService({
    jwtSecret,
    jwtExpiresIn,
    ...(userRepository ? { userRepository } : {}),
  });
  const authController = createAuthController({ authService, isProduction });
  const authenticate = createAuthMiddleware({
    jwtSecret,
    findUserById: authService.findUserById,
  });
  const originGuard = createOriginGuard(corsOrigins);

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1', createHealthRouter({ checkDbStatus }));
  app.use(
    '/api/v1/auth',
    createAuthRouter({
      authController,
      authenticate,
      originGuard,
      rateLimitWindowMs,
      authRateLimitMax,
    }),
  );

  if (typeof registerExtraRoutes === 'function') {
    registerExtraRoutes(app, { authenticate });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
