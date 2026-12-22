import request from 'supertest';
import { createApp } from '../src/app.js';
import { USER_ROLES } from '../src/models/User.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const TEST_ORIGIN = 'http://localhost:5173';
const TEST_JWT_SECRET = 'test_jwt_secret_with_sufficient_length_12345';

function extractCookie(headers) {
  const setCookie = headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = list.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
  return raw ? raw.split(';')[0] : null;
}

describe('M10 Analytics Endpoints & Model Metrics Mapping', () => {
  it('computes summary, trends, and model-metrics directly from FastAPI /health', async () => {
    const users = [];
    const userRepository = {
      async findByEmail(email) {
        return users.find((u) => u.email === email) || null;
      },
      async findByEmailWithPassword(email) {
        return users.find((u) => u.email === email) || null;
      },
      async findById(id) {
        return users.find((u) => u._id === id) || null;
      },
      async create({ name, email, passwordHash, role }) {
        const u = { _id: `user-${users.length + 1}`, name, email, passwordHash, role: role || USER_ROLES.ANALYST };
        users.push(u);
        return u;
      },
    };

    const analyticsRepository = {
      async getSummaryForUser(userId) {
        expect(userId).toBe('user-1');
        return {
          totalScans: 5,
          urlScanCount: 2,
          emailScanCount: 3, // both 'text' and 'eml' combined
          phishingCount: 1,
          suspiciousCount: 0,
          safeCount: 1,
          unknownCount: 3,
          avgRiskScore: 48,
        };
      },
      async getTrendsForUser(userId, days) {
        expect(userId).toBe('user-1');
        expect(days).toBe(7);
        return [{ date: '2026-12-22', safe: 1, suspicious: 0, phishing: 1 }];
      },
    };

    const mlClient = {
      async getHealth() {
        return {
          available: true,
          serviceStatus: 'ok',
          modelAvailable: true,
          modelVersion: 'tfidf-logreg-char-v1',
          modelMetadata: {
            model_type: 'TfidfVectorizer(char_wb, 3-5) + LogisticRegression',
            sample_count: 20,
          },
        };
      },
    };

    const app = createApp({
      corsOrigins: [TEST_ORIGIN],
      jwtSecret: TEST_JWT_SECRET,
      userRepository,
      analyticsRepository,
      mlClient,
    });

    const unauth = await request(app).get('/api/v1/analytics/summary');
    expect(unauth.status).toBe(401);

    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'Analyst', email: 'an@corp.example', password: 'Password123!' });
    const cookie = extractCookie(reg.headers);

    const sumRes = await request(app).get('/api/v1/analytics/summary').set('Cookie', cookie);
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.summary).toEqual({
      totalScans: 5,
      urlScanCount: 2,
      emailScanCount: 3,
      phishingCount: 1,
      suspiciousCount: 0,
      safeCount: 1,
      unknownCount: 3,
      avgRiskScore: 48,
    });

    const trendsRes = await request(app).get('/api/v1/analytics/trends').set('Cookie', cookie);
    expect(trendsRes.status).toBe(200);
    expect(trendsRes.body.trends).toEqual([
      { date: '2026-12-22', safe: 1, suspicious: 0, phishing: 1 },
    ]);

    const metricsRes = await request(app)
      .get('/api/v1/analytics/model-metrics')
      .set('Cookie', cookie);
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.body).toEqual({
      serviceStatus: 'ok',
      modelAvailable: true,
      modelVersion: 'tfidf-logreg-char-v1',
      modelMetadata: {
        model_type: 'TfidfVectorizer(char_wb, 3-5) + LogisticRegression',
        sample_count: 20,
      },
    });
    expect(metricsRes.body.serviceAvailable).toBeUndefined();
  });
});
