import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..', '..');

const WEAK_SECRET_PATTERNS = [
  'replace_with',
  'changeme',
  'secret',
  'default',
  'password',
  'jwt_secret',
];

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce
      .number({ invalid_type_error: 'PORT must be a number' })
      .int()
      .min(1, 'PORT must be >= 1')
      .max(65535, 'PORT must be <= 65535')
      .default(5000),
    MONGO_URI: z
      .string({ required_error: 'MONGO_URI is required' })
      .trim()
      .min(1, 'MONGO_URI is required')
      .refine(
        (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
        'MONGO_URI must start with mongodb:// or mongodb+srv://',
      ),
    CORS_ORIGIN: z
      .string({ required_error: 'CORS_ORIGIN is required' })
      .trim()
      .min(1, 'CORS_ORIGIN is required'),
    JWT_SECRET: z.string().trim().optional(),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('1d'),
    ML_SERVICE_URL: z
      .string()
      .trim()
      .default('http://127.0.0.1:8000')
      .refine((val) => {
        try {
          const u = new URL(val);
          return ['http:', 'https:'].includes(u.protocol);
        } catch {
          return false;
        }
      }, 'ML_SERVICE_URL must be a valid http or https URL'),
    ML_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
    INTERNAL_API_KEY: z.string().trim().optional(),
    GEMINI_API_KEY: z.string().trim().optional(),
    GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash'),
    GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
    JSON_BODY_LIMIT: z.string().trim().min(1).default('100kb'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(15),
    SCAN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    TRUST_PROXY: z
      .string()
      .trim()
      .optional()
      .refine(
        (val) => !val || net.isIP(val) !== 0,
        'TRUST_PROXY must be a single valid IPv4 or IPv6 proxy address',
      ),
    LOG_LEVEL: z
      .enum(['error', 'warn', 'info', 'http', 'debug'])
      .optional(),
  })
  .superRefine((data, ctx) => {
    const secret = data.JWT_SECRET;
    const internalKey = data.INTERNAL_API_KEY;

    if (data.NODE_ENV === 'production') {
      if (!secret || secret.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters in production',
        });
      } else {
        const lower = secret.toLowerCase();
        if (WEAK_SECRET_PATTERNS.some((pattern) => lower.includes(pattern))) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['JWT_SECRET'],
            message: 'JWT_SECRET must not use a placeholder or weak value in production',
          });
        }
      }

      if (!internalKey || internalKey.length < 16) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['INTERNAL_API_KEY'],
          message: 'INTERNAL_API_KEY must be at least 16 characters in production',
        });
      } else if (
        WEAK_SECRET_PATTERNS.some((pattern) => internalKey.toLowerCase().includes(pattern))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['INTERNAL_API_KEY'],
          message: 'INTERNAL_API_KEY must not use a placeholder or weak value in production',
        });
      }
    } else if (data.NODE_ENV === 'development') {
      if (!secret || secret.length < 16) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 16 characters in development',
        });
      }
      if (!internalKey || internalKey.length < 16) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['INTERNAL_API_KEY'],
          message: 'INTERNAL_API_KEY must be at least 16 characters in development',
        });
      }
    }
  });

/**
 * Parse and validate a comma-separated CORS_ORIGIN string.
 * Rejects wildcard `*` and non-HTTP(S) URLs to enforce a strict allowlist.
 * @param {string} rawOrigins
 * @returns {string[]}
 */
export function parseCorsOrigins(rawOrigins) {
  const origins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('Invalid environment configuration: CORS_ORIGIN must contain at least one origin.');
  }

  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('Invalid environment configuration: CORS_ORIGIN must not use wildcard "*".');
    }
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid environment configuration: CORS_ORIGIN contains invalid URL "${origin}".`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`Invalid environment configuration: CORS_ORIGIN must use http or https ("${origin}").`);
    }
  }

  return origins;
}

/**
 * Load `.env` (when using `process.env`) and validate backend configuration.
 * Never logs or exposes secret values in error messages.
 * @param {Record<string, string | undefined>} [source]
 */
export function loadEnv(source = process.env) {
  if (source === process.env) {
    dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });
  }

  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const corsOrigins = parseCorsOrigins(result.data.CORS_ORIGIN);

  return Object.freeze({
    ...result.data,
    corsOrigins,
  });
}
