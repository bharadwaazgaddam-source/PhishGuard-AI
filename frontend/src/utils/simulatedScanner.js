import { defangUrl, parseUrlSafely } from './urlFormatter';
import { getVerdictFromScore } from './verdictHelpers';

export const SIMULATED_URL_DISCLAIMER =
  'Simulated URL structure preview only — URL structure alone cannot establish whether a website is malicious. No network request, DNS lookup, or live ML inference was performed.';

const SUSPICIOUS_KEYWORDS = [
  'login',
  'signin',
  'verify',
  'update',
  'secure',
  'account',
  'password',
  'credential',
  'payroll',
  'billing',
  'wallet',
  'confirm',
];

/**
 * Perform deterministic, passive structural URL parsing for Demo Analyst Mode.
 * Zero-execution policy: never fetches, crawls, renders, or resolves DNS for the URL.
 *
 * @param {string} rawUrl
 */
export function simulateUrlScan(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      ok: false,
      error: 'Enter a URL string to inspect its structure.',
    };
  }

  const trimmed = rawUrl.trim();
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const rawScheme = schemeMatch[1].toLowerCase();
    if (!['http', 'https', 'hxxp', 'hxxps'].includes(rawScheme)) {
      return {
        ok: false,
        error:
          'Unsupported URL scheme. Only HTTP and HTTPS URLs are supported for passive inspection.',
      };
    }
  }

  const parsed = parseUrlSafely(trimmed);

  if (
    !parsed.valid ||
    !parsed.hostname ||
    !['http:', 'https:'].includes(parsed.protocol)
  ) {
    return {
      ok: false,
      error: 'Unable to parse URL structure. Provide a valid hostname or URL.',
    };
  }

  const indicators = [];
  let riskScore = 10;

  if (parsed.protocol === 'http:') {
    riskScore += 18;
    indicators.push({
      id: 'insecure-scheme',
      label: 'Unencrypted HTTP scheme',
      severity: 'warn',
      detail: 'URL uses http:// instead of https://.',
    });
  } else {
    indicators.push({
      id: 'https-scheme',
      label: 'HTTPS scheme present',
      severity: 'safe',
      detail: 'Scheme is https:// (does not guarantee site legitimacy).',
    });
  }

  if (parsed.isIpHost) {
    riskScore += 32;
    indicators.push({
      id: 'ip-host',
      label: 'Direct IP address host',
      severity: 'danger',
      detail: 'Hostname is a raw IP address rather than a registered domain.',
    });
  }

  if (parsed.hasPunycode) {
    riskScore += 28;
    indicators.push({
      id: 'punycode',
      label: 'Punycode (xn--) label detected',
      severity: 'danger',
      detail: 'Internationalized domain encoding can be used for lookalike domains.',
    });
  }

  const hostParts = parsed.hostname.split('.').filter(Boolean);
  if (hostParts.length >= 4) {
    riskScore += 16;
    indicators.push({
      id: 'deep-subdomain',
      label: 'Multiple subdomain levels',
      severity: 'warn',
      detail: `Hostname contains ${hostParts.length} dot-separated labels.`,
    });
  }

  if (trimmed.includes('@')) {
    riskScore += 25;
    indicators.push({
      id: 'at-symbol',
      label: 'Embedded @ symbol in URL',
      severity: 'danger',
      detail: 'The @ character can obscure the true destination host.',
    });
  }

  const lowerCombined = `${parsed.hostname}${parsed.pathname}${parsed.search}`.toLowerCase();
  const matchedKeywords = SUSPICIOUS_KEYWORDS.filter((kw) =>
    lowerCombined.includes(kw),
  );
  if (matchedKeywords.length > 0) {
    riskScore += Math.min(30, matchedKeywords.length * 12);
    indicators.push({
      id: 'keyword-signals',
      label: 'Credential/account lure keywords',
      severity: matchedKeywords.length >= 2 ? 'danger' : 'warn',
      detail: `Matched structural tokens: ${matchedKeywords.join(', ')}.`,
    });
  }

  if (trimmed.length > 90) {
    riskScore += 10;
    indicators.push({
      id: 'long-url',
      label: 'Unusually long URL string',
      severity: 'warn',
      detail: `URL length is ${trimmed.length} characters.`,
    });
  }

  const clampedScore = Math.max(0, Math.min(100, riskScore));
  const verdict = getVerdictFromScore(clampedScore);
  const defanged = defangUrl(parsed.normalized) || parsed.defanged;

  return {
    ok: true,
    scan: {
      id: `sim-url-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isSimulated: true,
      sourceType: 'url',
      subject: `[SIMULATED] Passive URL Check: ${parsed.hostname}`,
      sender: 'N/A (URL-only passive check)',
      verdict,
      riskScore: clampedScore,
      confidence: null,
      urls: [defanged],
      parsedUrl: {
        defanged,
        hostname: parsed.hostname,
        protocol: parsed.protocol,
        pathname: parsed.pathname,
        isIpHost: parsed.isIpHost,
        hasPunycode: parsed.hasPunycode,
      },
      indicators,
      disclaimer: SIMULATED_URL_DISCLAIMER,
      authPosture: {
        spf: 'unavailable',
        dkim: 'unavailable',
        dmarc: 'unavailable',
      },
      createdAt: new Date().toISOString(),
    },
  };
}
