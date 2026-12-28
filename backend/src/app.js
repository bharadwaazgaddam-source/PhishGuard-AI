import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createAnalyticsController } from './controllers/analyticsController.js';
import { createAuthController } from './controllers/authController.js';
import { createChatController } from './controllers/chatController.js';
import { createScanController } from './controllers/scanController.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createOriginGuard } from './middleware/originGuard.js';
import { createAnalyticsRouter } from './routes/analyticsRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createChatRouter } from './routes/chatRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createScanRouter } from './routes/scanRoutes.js';
import { createAnalyticsService } from './services/analyticsService.js';
import { createAuthService } from './services/authService.js';
import { createChatService } from './services/chatService.js';
import { createGeminiService } from './services/geminiService.js';
import { createMlClient } from './services/mlClient.js';
import { createScanService } from './services/scanService.js';

/**
 * Build and configure the Express application without starting the HTTP listener.
 */
export function createApp({
  corsOrigins = ['http://localhost:5173'],
  jsonLimit = '100kb',
  rateLimitWindowMs = 900000,
  rateLimitMax = 100,
  authRateLimitMax = 15,
  scanRateLimitMax = 30,
  aiRateLimitMax = 20,
  jwtSecret,
  jwtExpiresIn = '1d',
  isProduction = false,
  trustProxy = null,
  mlServiceUrl = 'http://127.0.0.1:8000',
  mlRequestTimeoutMs = 10000,
  internalApiKey,
  geminiApiKey,
  geminiModel = 'gemini-3.5-flash',
  geminiTimeoutMs = 15000,
  geminiService: injectedGeminiService = null,
  mlClient: injectedMlClient = null,
  userRepository,
  scanRepository,
  analyticsRepository,
  checkDbStatus,
  registerExtraRoutes = null,
} = {}) {
  const app = express();
  const allowedOrigins = new Set(corsOrigins);

  if (isProduction && trustProxy) {
    // Trust only the exact static Nginx frontend container IP on the edge network
    // so internal peers (ml-service, mongo) cannot spoof X-Forwarded-For headers.
    app.set('trust proxy', trustProxy);
  }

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

  const mlClient =
    injectedMlClient ||
    createMlClient({
      baseUrl: mlServiceUrl,
      internalApiKey,
      timeoutMs: mlRequestTimeoutMs,
    });

  const scanService = createScanService({
    mlClient,
    ...(scanRepository ? { scanRepository } : {}),
  });
  const scanController = createScanController({ scanService });

  const analyticsService = createAnalyticsService({
    mlClient,
    ...(analyticsRepository ? { analyticsRepository } : {}),
  });
  const analyticsController = createAnalyticsController({ analyticsService });

  const geminiService =
    injectedGeminiService ||
    createGeminiService({
      apiKey: geminiApiKey,
      model: geminiModel,
      timeoutMs: geminiTimeoutMs,
    });
  const chatService = createChatService({
    geminiService,
    scanRepository: scanService.getScanRepository(),
  });
  const chatController = createChatController({ chatService });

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
  app.use(
    '/api/v1/scans',
    createScanRouter({
      scanController,
      chatController,
      authenticate,
      originGuard,
      rateLimitWindowMs,
      scanRateLimitMax,
      aiRateLimitMax,
    }),
  );
  app.use(
    '/api/v1/analytics',
    createAnalyticsRouter({
      analyticsController,
      authenticate,
    }),
  );
  app.use(
    '/api/v1/chat',
    createChatRouter({
      chatController,
      authenticate,
      originGuard,
      rateLimitWindowMs,
      aiRateLimitMax,
    }),
  );

  if (typeof registerExtraRoutes === 'function') {
    registerExtraRoutes(app, { authenticate });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
