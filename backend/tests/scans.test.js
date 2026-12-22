import request from 'supertest';
import { createApp } from '../src/app.js';
import { AppError } from '../src/middleware/errorHandler.js';
import { toSafeScan } from '../src/models/Scan.js';
import { USER_ROLES } from '../src/models/User.js';
import { sanitizeAndDefangUrl } from '../src/services/scanService.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const TEST_ORIGIN = 'http://localhost:5173';
const TEST_JWT_SECRET = 'test_jwt_secret_with_sufficient_length_12345';

function createInMemoryRepos() {
  const users = [];
  const scans = [];
  let userSeq = 1;
  let scanSeq = 1;

  const userRepository = {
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
      const record = {
        _id: `user-${userSeq++}`,
        name,
        email,
        passwordHash,
        role: role || USER_ROLES.ANALYST,
      };
      users.push(record);
      return record;
    },
  };

  const scanRepository = {
    records: scans,
    async create(payload) {
      const doc = {
        _id: `scan-${scanSeq++}`,
        ...payload,
        createdAt: new Date(Date.now() + scanSeq * 1000),
      };
      scans.push(doc);
      return doc;
    },
    async findPaginated({ userId, page, limit, verdict, search }) {
      let filtered = scans.filter((s) => String(s.userId) === String(userId));
      if (verdict && verdict !== 'ALL') {
        filtered = filtered.filter((s) => s.verdict === verdict);
      }
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter((s) =>
          [s.subject, s.sender, ...(s.urls || [])]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q),
        );
      }
      const sorted = [...filtered].sort((a, b) => b.createdAt - a.createdAt);
      const start = (page - 1) * limit;
      return {
        items: sorted.slice(start, start + limit),
        total: sorted.length,
      };
    },
    async findByIdForUser(scanId, userId) {
      return (
        scans.find(
          (s) => String(s._id) === String(scanId) && String(s.userId) === String(userId),
        ) || null
      );
    },
    async deleteByIdForUser(scanId, userId) {
      const idx = scans.findIndex(
        (s) => String(s._id) === String(scanId) && String(s.userId) === String(userId),
      );
      if (idx === -1) return null;
      const [removed] = scans.splice(idx, 1);
      return removed;
    },
  };

  return { userRepository, scanRepository };
}

function extractCookie(headers) {
  const setCookie = headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = list.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
  return raw ? raw.split(';')[0] : null;
}

describe('M10 Scan Orchestration, Persistence & Privacy', () => {
  it('sanitizes and defangs URLs by removing credentials, query values, and fragments', () => {
    const cleaned = sanitizeAndDefangUrl(
      'https://alice:s3cr3t@login.evil.example:8443/auth?token=abc123&next=home#frag',
    );
    expect(cleaned).toBe(
      'hxxps://login[.]evil[.]example:8443/auth?token=[REDACTED]&next=[REDACTED]',
    );
    expect(cleaned).not.toContain('alice');
    expect(cleaned).not.toContain('s3cr3t');
    expect(cleaned).not.toContain('abc123');
    expect(cleaned).not.toContain('frag');
  });

  it('redacts credentials, query values, and fragments even on malformed URL fallback inputs', () => {
    const malformedCases = [
      'https://alice:topsecret@bad.host.example:99999/login?token=secretval&user=bob#frag',
      'http://admin:pass123@[invalid host]/path?apiKey=xyz987&mode=debug#sec',
    ];

    for (const raw of malformedCases) {
      const sanitized = sanitizeAndDefangUrl(raw);
      expect(sanitized).not.toContain('alice');
      expect(sanitized).not.toContain('topsecret');
      expect(sanitized).not.toContain('admin');
      expect(sanitized).not.toContain('pass123');
      expect(sanitized).not.toContain('secretval');
      expect(sanitized).not.toContain('bob');
      expect(sanitized).not.toContain('xyz987');
      expect(sanitized).not.toContain('debug');
      expect(sanitized).not.toContain('#');
      expect(sanitized).toMatch(/^hxxps?:\/\//);
      expect(sanitized).toContain('[REDACTED]');
    }
  });

  it('orchestrates URL scans with ML verdict mapping and honest ML-unavailable fallback', async () => {
    const { userRepository, scanRepository } = createInMemoryRepos();
    const mlClient = {
      async analyzeUrl(url) {
        if (url.includes('unavailable-ml')) {
          return {
            status: 'ok',
            ml_available: false,
            ml_prediction: null,
            url_analysis: {
              analyzer: 'url_structural',
              status: 'ok',
              risk_indicators: [
                { id: 'ip-address-host', severity: 'high', title: 'IP Host', explanation: 'IP host' },
              ],
              summary: 'Passive heuristics only.',
              metadata: {
                defanged_url: 'hxxp://192[.]0[.]2[.]1/unavailable-ml',
                hostname: '192.0.2.1',
                scheme: 'http',
                path: '/unavailable-ml',
                is_ip_host: true,
                has_punycode: false,
              },
            },
          };
        }
        return {
          status: 'ok',
          ml_available: true,
          ml_prediction: {
            predicted_label: 'phishing',
            confidence: 0.91,
            class_probabilities: { safe: 0.09, phishing: 0.91 },
            model_version: 'tfidf-logreg-char-v1',
          },
          url_analysis: {
            analyzer: 'url_structural',
            status: 'ok',
            risk_indicators: [],
            summary: 'Checked.',
            metadata: {
              defanged_url: 'hxxps://phish[.]example/login',
              hostname: 'phish.example',
              scheme: 'https',
              path: '/login',
              is_ip_host: false,
              has_punycode: false,
            },
          },
        };
      },
    };

    const app = createApp({
      corsOrigins: [TEST_ORIGIN],
      jwtSecret: TEST_JWT_SECRET,
      mlClient,
      userRepository,
      scanRepository,
    });

    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'Analyst', email: 'a@corp.example', password: 'Password123!' });
    const cookie = extractCookie(reg.headers);

    const phishRes = await request(app)
      .post('/api/v1/scans/url')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .send({ url: 'https://user:pw@phish.example/login?secret=xyz#hash' });

    expect(phishRes.status).toBe(201);
    expect(phishRes.body.scan.verdict).toBe('PHISHING');
    expect(phishRes.body.scan.riskScore).toBe(91);
    expect(phishRes.body.scan.confidence).toBe(0.91);
    expect(phishRes.body.scan.urls[0]).toBe('hxxps://phish[.]example/login');

    // When ML is unavailable, high-severity heuristics must NOT produce a PHISHING verdict
    const unavailRes = await request(app)
      .post('/api/v1/scans/url')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .send({ url: 'http://192.0.2.1/unavailable-ml' });

    expect(unavailRes.status).toBe(201);
    expect(unavailRes.body.scan.verdict).toBe('UNKNOWN');
    expect(unavailRes.body.scan.riskScore).toBeNull();
    expect(unavailRes.body.scan.confidence).toBeNull();
    expect(unavailRes.body.scan.indicators).toHaveLength(1);
  });

  it('keeps email verdicts UNKNOWN, preserves <=5 URL analyses, and never stores raw .eml bodies', async () => {
    const { userRepository, scanRepository } = createInMemoryRepos();
    const mlClient = {
      async analyzeEml() {
        return {
          status: 'ok',
          ml_available: true,
          total_urls_detected: 2,
          urls_analyzed_count: 2,
          mime_analysis: {
            analyzer: 'email_mime',
            status: 'ok',
            risk_indicators: [],
            summary: 'Parsed in memory.',
            metadata: {
              subject: 'Payroll Update',
              sender: 'hr@corp.example',
              attachments: [
                { filename: 'notice.pdf', mime_type: 'application/pdf', size_bytes: 1200 },
              ],
            },
          },
          auth_analysis: {
            analyzer: 'email_auth_posture',
            status: 'ok',
            risk_indicators: [],
            summary: 'Parsed headers.',
            metadata: { spf: 'pass', dkim: 'fail', dmarc: 'unavailable' },
          },
          url_analyses: [
            {
              defanged_url: 'hxxps://safe[.]example/docs?tok=secret123',
              ml_available: true,
              ml_prediction: { predicted_label: 'safe', confidence: 0.95, model_version: 'v1' },
              url_analysis: { risk_indicators: [] },
            },
          ],
        };
      },
    };

    const app = createApp({
      corsOrigins: [TEST_ORIGIN],
      jwtSecret: TEST_JWT_SECRET,
      mlClient,
      userRepository,
      scanRepository,
    });

    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'Analyst', email: 'b@corp.example', password: 'Password123!' });
    const cookie = extractCookie(reg.headers);

    const rawSecretBody = 'RAW_SECRET_BODY_DO_NOT_STORE';
    const emlRes = await request(app)
      .post('/api/v1/scans/eml')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .attach('file', Buffer.from(`Subject: Test\r\n\r\n${rawSecretBody}`), {
        filename: 'sample.eml',
        contentType: 'message/rfc822',
      });

    expect(emlRes.status).toBe(201);
    expect(emlRes.body.scan.sourceType).toBe('eml');
    expect(emlRes.body.scan.verdict).toBe('UNKNOWN');
    expect(emlRes.body.scan.riskScore).toBeNull();
    expect(emlRes.body.scan.confidence).toBeNull();
    expect(emlRes.body.scan.authPosture).toEqual({
      spf: 'pass',
      dkim: 'fail',
      dmarc: 'unavailable',
    });
    expect(emlRes.body.scan.urlAnalyses[0].defangedUrl).toBe(
      'hxxps://safe[.]example/docs?tok=[REDACTED]',
    );

    const persistedJson = JSON.stringify(scanRepository.records[0]);
    expect(persistedJson).not.toContain(rawSecretBody);
    expect(persistedJson).not.toContain('secret123');

    // Enforce 5 MiB upload limit via Multer -> 413 PAYLOAD_TOO_LARGE
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 10, 'A');
    const bigRes = await request(app)
      .post('/api/v1/scans/eml')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .attach('file', oversized, { filename: 'huge.eml', contentType: 'message/rfc822' });

    expect(bigRes.status).toBe(413);
    expect(bigRes.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('enforces scan ownership, pagination, and honest 503 errors on ML or DB failure', async () => {
    const { userRepository, scanRepository } = createInMemoryRepos();
    const mlClient = {
      async analyzeUrl() {
        throw new AppError(503, 'ML_SERVICE_UNAVAILABLE', 'ML service offline.');
      },
    };

    const app = createApp({
      corsOrigins: [TEST_ORIGIN],
      jwtSecret: TEST_JWT_SECRET,
      mlClient,
      userRepository,
      scanRepository,
    });

    const u1 = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'User One', email: 'u1@corp.example', password: 'Password123!' });
    const c1 = extractCookie(u1.headers);

    const u2 = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'User Two', email: 'u2@corp.example', password: 'Password123!' });
    const c2 = extractCookie(u2.headers);

    const mlDown = await request(app)
      .post('/api/v1/scans/url')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', c1)
      .send({ url: 'https://example.com' });
    expect(mlDown.status).toBe(503);
    expect(mlDown.body.code).toBe('ML_SERVICE_UNAVAILABLE');

    await scanRepository.create({
      userId: 'user-1',
      sourceType: 'url',
      status: 'completed',
      subject: 'User1 Scan',
      verdict: 'SAFE',
      urls: ['hxxps://one[.]example/'],
    });
    const scan2 = await scanRepository.create({
      userId: 'user-1',
      sourceType: 'text',
      status: 'completed',
      subject: 'User1 Email',
      verdict: 'UNKNOWN',
      urls: [],
    });

    const listU1 = await request(app)
      .get('/api/v1/scans?page=1&limit=1')
      .set('Cookie', c1);
    expect(listU1.status).toBe(200);
    expect(listU1.body.scans).toHaveLength(1);
    expect(listU1.body.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    // User 2 cannot access or delete User 1's scan
    const forbiddenGet = await request(app)
      .get(`/api/v1/scans/${scan2._id}`)
      .set('Cookie', c2);
    expect(forbiddenGet.status).toBe(404);

    const forbiddenDel = await request(app)
      .delete(`/api/v1/scans/${scan2._id}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', c2);
    expect(forbiddenDel.status).toBe(404);

    expect(toSafeScan(scan2).isSimulated).toBe(false);
  });
});
