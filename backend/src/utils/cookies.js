export const AUTH_COOKIE_NAME = 'pg_auth_token';

/**
 * Parse an HTTP Cookie header string into a key-value map without extra dependencies.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  if (typeof cookieHeader !== 'string' || !cookieHeader.trim()) {
    return {};
  }

  const result = {};
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    const rawVal = pair.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

/**
 * Return consistent HTTP-only cookie options for setting and clearing auth cookies.
 * Note: `clearCookie` must receive the same `httpOnly`, `sameSite`, `secure`, and `path`
 * attributes used when setting the cookie.
 * @param {{ isProduction?: boolean, maxAgeMs?: number }} [opts]
 */
export function getAuthCookieOptions({ isProduction = false, maxAgeMs } = {}) {
  const options = {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(isProduction),
    path: '/',
  };

  if (typeof maxAgeMs === 'number' && Number.isFinite(maxAgeMs)) {
    options.maxAge = maxAgeMs;
  }

  return options;
}
