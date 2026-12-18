import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { requireRole } from '../src/middleware/authMiddleware.js';
import User, { toSafeUser, USER_ROLES } from '../src/models/User.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const TEST_ORIGIN = 'http://localhost:5173';
const TEST_JWT_SECRET = 'test_jwt_secret_with_sufficient_length_12345';

function createInMemoryUserRepo() {
  const users = [];
  let seq = 1;

  return {
    users,
    async findByEmail(email) {
      return users.find((u) => u.email === email) || null;
    },
    async findByEmailWithPassword(email) {
      return users.find((u) => u.email === email) || null;
    },
    async findById(id) {
      return users.find((u) => u._id === id || u.id === id) || null;
    },
    async create({ name, email, passwordHash, role }) {
      if (users.some((u) => u.email === email)) {
        const dup = new Error('Duplicate email');
        dup.code = 11000;
        throw dup;
      }
      const record = {
        _id: `user-${seq++}`,
        name,
        email,
        passwordHash,
        role,
      };
      users.push(record);
      return record;
    },
  };
}

function extractAuthCookie(setCookieHeader) {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  return list.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`)) || null;
}

describe('M7 Authentication, User Model & Authorization', () => {
  describe('JWT environment validation', () => {
    it('rejects missing or weak JWT_SECRET in production and development', () => {
      expect(() =>
        loadEnv({
          NODE_ENV: 'production',
          PORT: '5000',
          MONGO_URI: 'mongodb://127.0.0.1:27017/phishguard_ai',
          CORS_ORIGIN: TEST_ORIGIN,
          JWT_SECRET: 'short',
        }),
      ).toThrow(/JWT_SECRET/i);

      expect(() =>
        loadEnv({
          NODE_ENV: 'production',
          PORT: '5000',
          MONGO_URI: 'mongodb://127.0.0.1:27017/phishguard_ai',
          CORS_ORIGIN: TEST_ORIGIN,
          JWT_SECRET: 'replace_with_a_long_random_jwt_secret_123456',
        }),
      ).toThrow(/placeholder or weak/i);

      expect(() =>
        loadEnv({
          NODE_ENV: 'development',
          PORT: '5000',
          MONGO_URI: 'mongodb://127.0.0.1:27017/phishguard_ai',
          CORS_ORIGIN: TEST_ORIGIN,
        }),
      ).toThrow(/JWT_SECRET/i);
    });
  });

  describe('User model serialization', () => {
    it('excludes passwordHash from User.toJSON and toSafeUser', () => {
      const doc = new User({
        name: 'Alice Analyst',
        email: 'ALICE@corp.example',
        passwordHash: '$2a$12$hashedvalue',
        role: USER_ROLES.ANALYST,
      });

      const json = doc.toJSON();
      expect(json).toEqual({
        id: String(doc._id),
        name: 'Alice Analyst',
        email: 'alice@corp.example',
        role: 'analyst',
      });
      expect(json.passwordHash).toBeUndefined();
      expect(toSafeUser(doc)).toEqual(json);
    });
  });

  describe('Registration, Login, Logout & /me', () => {
    const setupApp = ({ isProduction = false } = {}) => {
      const repo = createInMemoryUserRepo();
      const app = createApp({
        corsOrigins: [TEST_ORIGIN],
        jwtSecret: TEST_JWT_SECRET,
        jwtExpiresIn: '1h',
        isProduction,
        userRepository: repo,
        registerExtraRoutes: (expressApp, { authenticate }) => {
          expressApp.get(
            '/api/v1/admin-only',
            authenticate,
            requireRole(USER_ROLES.ADMIN),
            (req, res) => {
              res.status(200).json({ ok: true, user: req.user });
            },
          );
        },
      });
      return { app, repo };
    };

    it('registers a user, hashes password, assigns analyst role, and sets HTTP-only cookie', async () => {
      const { app, repo } = setupApp();

      const res = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Alex Morgan',
          email: 'Alex@Corp.Example',
          password: 'StrongPassword123!',
          role: 'admin', // Must be ignored on public registration
        });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        user: {
          id: 'user-1',
          name: 'Alex Morgan',
          email: 'alex@corp.example',
          role: 'analyst',
        },
      });
      expect(res.body.token).toBeUndefined();
      expect(res.body.user.passwordHash).toBeUndefined();

      expect(repo.users).toHaveLength(1);
      expect(repo.users[0].passwordHash).not.toBe('StrongPassword123!');
      expect(
        await bcrypt.compare('StrongPassword123!', repo.users[0].passwordHash),
      ).toBe(true);

      const cookie = extractAuthCookie(res.headers['set-cookie']);
      expect(cookie).toBeTruthy();
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).not.toMatch(/Secure/i);
    });

    it('rejects invalid registration input and duplicate emails', async () => {
      const { app } = setupApp();

      const invalid = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'A',
          email: 'not-an-email',
          password: 'short',
        });

      expect(invalid.status).toBe(400);
      expect(invalid.body.code).toBe('VALIDATION_ERROR');

      await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Alex Morgan',
          email: 'alex@corp.example',
          password: 'StrongPassword123!',
        });

      const dup = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Alex Two',
          email: 'ALEX@corp.example',
          password: 'StrongPassword123!',
        });

      expect(dup.status).toBe(409);
      expect(dup.body.code).toBe('EMAIL_ALREADY_EXISTS');
    });

    it('logs in with valid credentials and rejects wrong password or unknown email generically', async () => {
      const { app } = setupApp();

      await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Alex Morgan',
          email: 'alex@corp.example',
          password: 'StrongPassword123!',
        });

      const wrongPass = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', TEST_ORIGIN)
        .send({
          email: 'alex@corp.example',
          password: 'WrongPassword!',
        });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.code).toBe('INVALID_CREDENTIALS');
      expect(wrongPass.body.message).toBe('Invalid email or password.');

      const unknownEmail = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', TEST_ORIGIN)
        .send({
          email: 'nobody@corp.example',
          password: 'StrongPassword123!',
        });
      expect(unknownEmail.status).toBe(401);
      expect(unknownEmail.body.code).toBe('INVALID_CREDENTIALS');
      expect(unknownEmail.body.message).toBe('Invalid email or password.');

      const ok = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', TEST_ORIGIN)
        .send({
          email: 'alex@corp.example',
          password: 'StrongPassword123!',
        });
      expect(ok.status).toBe(200);
      expect(ok.body.user).toEqual({
        id: 'user-1',
        name: 'Alex Morgan',
        email: 'alex@corp.example',
        role: 'analyst',
      });
      expect(ok.body.token).toBeUndefined();
      expect(ok.body.user.passwordHash).toBeUndefined();
    });

    it('sets Secure cookies in production and clears cookie on logout with matching options', async () => {
      const { app } = setupApp({ isProduction: true });

      const reg = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Prod User',
          email: 'prod@corp.example',
          password: 'StrongPassword123!',
        });

      const setCookie = extractAuthCookie(reg.headers['set-cookie']);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);
      expect(setCookie).toMatch(/Secure/i);

      const logout = await request(app)
        .post('/api/v1/auth/logout')
        .set('Origin', TEST_ORIGIN);

      expect(logout.status).toBe(200);
      const clearedCookie = extractAuthCookie(logout.headers['set-cookie']);
      expect(clearedCookie).toMatch(new RegExp(`^${AUTH_COOKIE_NAME}=;`));
      expect(clearedCookie).toMatch(/HttpOnly/i);
      expect(clearedCookie).toMatch(/SameSite=Lax/i);
      expect(clearedCookie).toMatch(/Secure/i);
    });

    it('handles /auth/me for authenticated, unauthenticated, invalid/expired JWT, and deleted user', async () => {
      const { app, repo } = setupApp();

      const unauth = await request(app).get('/api/v1/auth/me');
      expect(unauth.status).toBe(401);
      expect(unauth.body.code).toBe('AUTH_REQUIRED');

      const reg = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Alex Morgan',
          email: 'alex@corp.example',
          password: 'StrongPassword123!',
        });

      const authCookie = extractAuthCookie(reg.headers['set-cookie']).split(';')[0];

      const meOk = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', authCookie);
      expect(meOk.status).toBe(200);
      expect(meOk.body).toEqual({
        user: {
          id: 'user-1',
          name: 'Alex Morgan',
          email: 'alex@corp.example',
          role: 'analyst',
        },
      });
      expect(meOk.body.user.passwordHash).toBeUndefined();

      const badToken = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', `${AUTH_COOKIE_NAME}=not.a.valid.jwt`);
      expect(badToken.status).toBe(401);
      expect(badToken.body.code).toBe('INVALID_TOKEN');

      const expiredJwt = jwt.sign(
        { sub: 'user-1', role: 'analyst' },
        TEST_JWT_SECRET,
        { expiresIn: -10 },
      );
      const expiredRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredJwt}`);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.code).toBe('INVALID_TOKEN');

      // Remove user from store after token issuance
      repo.users.length = 0;
      const missingUserRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', authCookie);
      expect(missingUserRes.status).toBe(401);
      expect(missingUserRes.body.code).toBe('INVALID_SESSION');
    });

    it('enforces strict Origin validation on POST auth endpoints', async () => {
      const { app } = setupApp();

      const missingOrigin = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'a@b.com', password: 'Password123' });
      expect(missingOrigin.status).toBe(403);
      expect(missingOrigin.body.code).toBe('ORIGIN_REQUIRED');

      const badOrigin = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', 'https://attacker.example')
        .send({ name: 'Eve', email: 'eve@b.com', password: 'Password123' });
      expect(badOrigin.status).toBe(403);
      expect(badOrigin.body.code).toBe('CORS_ORIGIN_DENIED');

      const badLogout = await request(app)
        .post('/api/v1/auth/logout');
      expect(badLogout.status).toBe(403);
      expect(badLogout.body.code).toBe('ORIGIN_REQUIRED');
    });

    it('enforces role authorization middleware (403 for analyst, 200 for admin)', async () => {
      const { app, repo } = setupApp();

      const reg = await request(app)
        .post('/api/v1/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send({
          name: 'Analyst User',
          email: 'analyst@corp.example',
          password: 'StrongPassword123!',
        });
      const cookie = extractAuthCookie(reg.headers['set-cookie']).split(';')[0];

      const forbidden = await request(app)
        .get('/api/v1/admin-only')
        .set('Cookie', cookie);
      expect(forbidden.status).toBe(403);
      expect(forbidden.body.code).toBe('FORBIDDEN');

      // Elevate stored user role to admin to verify allowed role passes
      repo.users[0].role = USER_ROLES.ADMIN;
      const allowed = await request(app)
        .get('/api/v1/admin-only')
        .set('Cookie', cookie);
      expect(allowed.status).toBe(200);
      expect(allowed.body.ok).toBe(true);
    });
  });
});
