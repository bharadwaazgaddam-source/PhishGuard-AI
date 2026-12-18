import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { AppError } from '../src/middleware/errorHandler.js';
import { redactSensitive } from '../src/utils/logger.js';

describe('M6 Express Core, Security Middleware & Config', () => {
  describe('Environment configuration (loadEnv)', () => {
    it('loads valid configuration cleanly', () => {
      const env = loadEnv({
        NODE_ENV: 'test',
        PORT: '5001',
        MONGO_URI: 'mongodb://127.0.0.1:27017/phishguard_test',
        CORS_ORIGIN: 'http://localhost:5173, https://app.example.com',
      });

      expect(env.PORT).toBe(5001);
      expect(env.corsOrigins).toEqual([
        'http://localhost:5173',
        'https://app.example.com',
      ]);
    });

    it('fails clearly on missing MONGO_URI, invalid PORT, or wildcard CORS_ORIGIN', () => {
      expect(() =>
        loadEnv({
          PORT: '5000',
          CORS_ORIGIN: 'http://localhost:5173',
        }),
      ).toThrow(/MONGO_URI/i);

      expect(() =>
        loadEnv({
          PORT: '99999',
          MONGO_URI: 'mongodb://127.0.0.1:27017/phishguard_test',
          CORS_ORIGIN: 'http://localhost:5173',
        }),
      ).toThrow(/PORT/i);

      expect(() =>
        loadEnv({
          NODE_ENV: 'test',
          PORT: '5000',
          MONGO_URI: 'mongodb://127.0.0.1:27017/phishguard_test',
          CORS_ORIGIN: '*',
        }),
      ).toThrow(/wildcard/i);
    });
  });

  describe('Logger redaction', () => {
    it('redacts sensitive fields recursively', () => {
      const output = redactSensitive({
        user: 'analyst',
        password: 'secret-password',
        headers: {
          authorization: 'Bearer abc',
          cookie: 'sid=123',
          'x-internal-api-key': 'internal-secret',
        },
      });

      expect(output).toEqual({
        user: 'analyst',
        password: '[REDACTED]',
        headers: {
          authorization: '[REDACTED]',
          cookie: '[REDACTED]',
          'x-internal-api-key': '[REDACTED]',
        },
      });
    });
  });

  describe('Health endpoint', () => {
    it('returns 200 ok when database is connected without exposing secrets', async () => {
      const app = createApp({
        checkDbStatus: () => 'connected',
      });

      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'ok',
        service: 'phishguard-ai-backend',
        database: 'connected',
      });
      expect(res.body.mongoUri).toBeUndefined();
      expect(res.body.env).toBeUndefined();
    });

    it('returns 503 unavailable when database is disconnected', async () => {
      const app = createApp({
        checkDbStatus: () => 'disconnected',
      });

      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({
        status: 'unavailable',
        service: 'phishguard-ai-backend',
        database: 'disconnected',
      });
    });
  });

  describe('Security middleware & error normalization', () => {
    const buildTestApp = () =>
      createApp({
        corsOrigins: ['http://localhost:5173'],
        jsonLimit: '1kb',
        checkDbStatus: () => 'connected',
        registerExtraRoutes: (app) => {
          app.post('/api/v1/test-echo', (req, res) => {
            res.status(200).json({ received: req.body });
          });
          app.get('/api/v1/test-app-error', (_req, _res, next) => {
            next(new AppError(400, 'BAD_INPUT', 'Invalid payload', { field: 'url' }));
          });
          app.get('/api/v1/test-crash', (_req, _res, next) => {
            next(new Error('Sensitive internal failure'));
          });
        },
      });

    it('sets Helmet security headers and hides x-powered-by', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v1/health');

      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBeDefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('allows configured CORS origin and rejects disallowed origins', async () => {
      const app = buildTestApp();

      const allowed = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:5173');
      expect(allowed.status).toBe(200);
      expect(allowed.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      expect(allowed.headers['access-control-allow-credentials']).toBe('true');

      const rejected = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'https://evil.example');
      expect(rejected.status).toBe(403);
      expect(rejected.body).toEqual({
        status: 403,
        code: 'CORS_ORIGIN_DENIED',
        message: 'Origin is not allowed by CORS policy.',
        details: null,
      });
    });

    it('enforces JSON body-size limits with 413 PAYLOAD_TOO_LARGE', async () => {
      const app = buildTestApp();
      const oversized = 'x'.repeat(2048);

      const res = await request(app)
        .post('/api/v1/test-echo')
        .send({ data: oversized });

      expect(res.status).toBe(413);
      expect(res.body).toEqual({
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum allowed size.',
        details: null,
      });
    });

    it('returns normalized 404 response for unknown routes', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v1/unknown-endpoint');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Route not found: GET /api/v1/unknown-endpoint',
        details: null,
      });
    });

    it('normalizes AppError and unexpected 500 errors without leaking internals', async () => {
      const app = buildTestApp();

      const appErr = await request(app).get('/api/v1/test-app-error');
      expect(appErr.status).toBe(400);
      expect(appErr.body).toEqual({
        status: 400,
        code: 'BAD_INPUT',
        message: 'Invalid payload',
        details: { field: 'url' },
      });

      const crash = await request(app).get('/api/v1/test-crash');
      expect(crash.status).toBe(500);
      expect(crash.body).toEqual({
        status: 500,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected server error occurred.',
        details: null,
      });
    });
  });
});
