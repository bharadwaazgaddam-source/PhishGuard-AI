import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { loadEnv } from './config/env.js';
import logger from './utils/logger.js';

let server = null;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info('Shutting down backend server', { signal });

  try {
    if (server) {
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
    }
    await disconnectDatabase();
  } catch (err) {
    logger.error('Error during graceful shutdown', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }

  process.exit(exitCode);
}

async function startServer() {
  let env;
  try {
    env = loadEnv();
  } catch (err) {
    logger.error('Startup aborted due to invalid configuration', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }

  try {
    await connectDatabase(env.MONGO_URI);
  } catch {
    process.exit(1);
  }

  const app = createApp({
    corsOrigins: env.corsOrigins,
    jsonLimit: env.JSON_BODY_LIMIT,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: env.RATE_LIMIT_MAX,
    authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
    scanRateLimitMax: env.SCAN_RATE_LIMIT_MAX,
    aiRateLimitMax: env.AI_RATE_LIMIT_MAX,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    isProduction: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY || null,
    mlServiceUrl: env.ML_SERVICE_URL,
    mlRequestTimeoutMs: env.ML_REQUEST_TIMEOUT_MS,
    internalApiKey: env.INTERNAL_API_KEY,
    geminiApiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_MODEL,
    geminiTimeoutMs: env.GEMINI_TIMEOUT_MS,
  });

  server = app.listen(env.PORT, () => {
    logger.info(`PhishGuard-AI backend listening on port ${env.PORT}`, {
      env: env.NODE_ENV,
    });
  });

  server.on('error', (err) => {
    logger.error('HTTP server error', {
      error: err instanceof Error ? err.message : String(err),
    });
    shutdown('SERVER_ERROR', 1);
  });

  process.on('SIGINT', () => shutdown('SIGINT', 0));
  process.on('SIGTERM', () => shutdown('SIGTERM', 0));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', {
      error: reason instanceof Error ? reason.message : String(reason),
    });
    shutdown('UNHANDLED_REJECTION', 1);
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', {
      error: err instanceof Error ? err.message : String(err),
    });
    shutdown('UNCAUGHT_EXCEPTION', 1);
  });
}

startServer();
