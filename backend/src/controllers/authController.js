import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../utils/cookies.js';

const registerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(100, 'Name must not exceed 100 characters.'),
  email: z
    .string({ required_error: 'Email is required.' })
    .trim()
    .email('Enter a valid email address.'),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password must not exceed 128 characters.'),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required.' })
    .trim()
    .email('Enter a valid email address.'),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(1, 'Password is required.'),
});

function parseBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request input.', details);
  }
  return result.data;
}

/**
 * Create authentication route handlers.
 */
export function createAuthController({ authService, isProduction = false }) {
  const setCookieOpts = getAuthCookieOptions({ isProduction });
  const clearCookieOpts = getAuthCookieOptions({ isProduction });

  async function register(req, res, next) {
    try {
      const payload = parseBody(registerSchema, req.body);
      const { user, token } = await authService.register(payload);

      res.cookie(AUTH_COOKIE_NAME, token, setCookieOpts);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const payload = parseBody(loginSchema, req.body);
      const { user, token } = await authService.login(payload);

      res.cookie(AUTH_COOKIE_NAME, token, setCookieOpts);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }

  function logout(_req, res) {
    res.clearCookie(AUTH_COOKIE_NAME, clearCookieOpts);
    res.status(200).json({ message: 'Signed out successfully.' });
  }

  function me(req, res) {
    res.status(200).json({ user: req.user });
  }

  return {
    register,
    login,
    logout,
    me,
  };
}
