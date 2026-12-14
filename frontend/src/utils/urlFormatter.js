/**
 * Passive URL formatting and inspection helpers.
 * Zero-execution policy: functions in this module perform string and URL parsing only
 * and NEVER fetch, crawl, render, or open submitted URLs.
 */

const IP_V4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

/**
 * Refang a defanged URL (e.g. `hxxps://example[.]com` -> `https://example.com`)
 * for passive parsing only.
 * @param {string} rawUrl
 * @returns {string}
 */
export function refangUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return '';
  }
  return rawUrl
    .trim()
    .replace(/^hxxps:\/\//i, 'https://')
    .replace(/^hxxp:\/\//i, 'http://')
    .replace(/\[\.\]/g, '.')
    .replace(/\(\.\)/g, '.');
}

/**
 * Defang a URL so it can be displayed safely without becoming an accidental clickable link.
 * @param {string} rawUrl
 * @returns {string}
 */
export function defangUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return '';
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '';
  }

  const parsed = parseUrlSafely(trimmed);
  if (!parsed.valid) {
    return trimmed
      .replace(/^https:\/\//i, 'hxxps://')
      .replace(/^http:\/\//i, 'hxxp://')
      .replace(/\./g, '[.]');
  }

  const safeScheme = parsed.protocol.replace(/^https:/i, 'hxxps:').replace(/^http:/i, 'hxxp:');
  const safeHost = parsed.hostname.replace(/\./g, '[.]');
  const portPart = parsed.port ? `:${parsed.port}` : '';
  return `${safeScheme}//${safeHost}${portPart}${parsed.pathname}${parsed.search}`;
}

/**
 * Safely parse a URL string without throwing or performing any network I/O.
 * @param {string} rawUrl
 */
export function parseUrlSafely(rawUrl) {
  const cleaned = refangUrl(rawUrl);
  if (!cleaned) {
    return {
      valid: false,
      normalized: '',
      defanged: '',
      protocol: '',
      hostname: '',
      port: '',
      pathname: '',
      search: '',
      isIpHost: false,
      hasPunycode: false,
    };
  }

  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleaned)
    ? cleaned
    : `http://${cleaned}`;

  try {
    const parsed = new URL(withScheme);
    const hostname = parsed.hostname.toLowerCase();
    const isIpHost = IP_V4_REGEX.test(hostname) || hostname.startsWith('[');
    const hasPunycode = hostname.includes('xn--');

    return {
      valid: Boolean(hostname),
      normalized: parsed.toString(),
      defanged: `${parsed.protocol.replace(/^https:/i, 'hxxps:').replace(/^http:/i, 'hxxp:')}//${hostname.replace(/\./g, '[.]')}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}${parsed.search}`,
      protocol: parsed.protocol,
      hostname,
      port: parsed.port,
      pathname: parsed.pathname,
      search: parsed.search,
      isIpHost,
      hasPunycode,
    };
  } catch {
    return {
      valid: false,
      normalized: '',
      defanged: cleaned.replace(/\./g, '[.]'),
      protocol: '',
      hostname: '',
      port: '',
      pathname: '',
      search: '',
      isIpHost: false,
      hasPunycode: false,
    };
  }
}

/**
 * Truncate a URL string for compact table or badge display.
 * @param {string} url
 * @param {number} [maxLength=64]
 * @returns {string}
 */
export function truncateUrl(url, maxLength = 64) {
  if (typeof url !== 'string') {
    return '';
  }
  const trimmed = url.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  if (maxLength <= 3) {
    return trimmed.slice(0, Math.max(0, maxLength));
  }
  return `${trimmed.slice(0, maxLength - 3)}...`;
}
