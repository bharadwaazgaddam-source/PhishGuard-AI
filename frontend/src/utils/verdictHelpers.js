export const VERDICTS = Object.freeze({
  SAFE: 'SAFE',
  SUSPICIOUS: 'SUSPICIOUS',
  PHISHING: 'PHISHING',
  UNKNOWN: 'UNKNOWN',
});

const VERDICT_META = Object.freeze({
  [VERDICTS.SAFE]: {
    key: VERDICTS.SAFE,
    label: 'Safe',
    textClass: 'text-cyber-safe',
    bgClass: 'bg-cyber-safe/10',
    borderClass: 'border-cyber-safe/30',
    badgeClass: 'bg-cyber-safe/10 text-cyber-safe border-cyber-safe/30',
    accentHex: '#10b981',
  },
  [VERDICTS.SUSPICIOUS]: {
    key: VERDICTS.SUSPICIOUS,
    label: 'Suspicious',
    textClass: 'text-cyber-warn',
    bgClass: 'bg-cyber-warn/10',
    borderClass: 'border-cyber-warn/30',
    badgeClass: 'bg-cyber-warn/10 text-cyber-warn border-cyber-warn/30',
    accentHex: '#f59e0b',
  },
  [VERDICTS.PHISHING]: {
    key: VERDICTS.PHISHING,
    label: 'Phishing',
    textClass: 'text-cyber-danger',
    bgClass: 'bg-cyber-danger/10',
    borderClass: 'border-cyber-danger/30',
    badgeClass: 'bg-cyber-danger/10 text-cyber-danger border-cyber-danger/30',
    accentHex: '#ef4444',
  },
  [VERDICTS.UNKNOWN]: {
    key: VERDICTS.UNKNOWN,
    label: 'Unavailable',
    textClass: 'text-cyber-muted',
    bgClass: 'bg-slate-500/10',
    borderClass: 'border-slate-500/30',
    badgeClass: 'bg-slate-500/10 text-cyber-muted border-slate-500/30',
    accentHex: '#94a3b8',
  },
});

const VERDICT_ALIASES = Object.freeze({
  safe: VERDICTS.SAFE,
  legitimate: VERDICTS.SAFE,
  benign: VERDICTS.SAFE,
  clean: VERDICTS.SAFE,
  suspicious: VERDICTS.SUSPICIOUS,
  warning: VERDICTS.SUSPICIOUS,
  warn: VERDICTS.SUSPICIOUS,
  phishing: VERDICTS.PHISHING,
  malicious: VERDICTS.PHISHING,
  danger: VERDICTS.PHISHING,
});

/**
 * Normalize an arbitrary verdict string into a canonical `VERDICTS` key.
 * @param {string | null | undefined} verdict
 * @returns {'SAFE' | 'SUSPICIOUS' | 'PHISHING' | 'UNKNOWN'}
 */
export function normalizeVerdict(verdict) {
  if (typeof verdict !== 'string') {
    return VERDICTS.UNKNOWN;
  }
  const normalized = verdict.trim().toLowerCase();
  return VERDICT_ALIASES[normalized] || VERDICTS.UNKNOWN;
}

/**
 * Return semantic UI metadata for a verdict.
 * @param {string | null | undefined} verdict
 */
export function getVerdictMeta(verdict) {
  const key = normalizeVerdict(verdict);
  return VERDICT_META[key];
}

/**
 * Derive a semantic verdict tier from a numeric risk score (`0..100` or `0..1`).
 * Never fabricates a verdict when the score is missing or non-numeric.
 * @param {number | null | undefined} score
 * @returns {'SAFE' | 'SUSPICIOUS' | 'PHISHING' | 'UNKNOWN'}
 */
export function getVerdictFromScore(score) {
  if (typeof score !== 'number' || Number.isNaN(score) || !Number.isFinite(score)) {
    return VERDICTS.UNKNOWN;
  }

  const normalizedScore = score > 0 && score <= 1 ? score * 100 : score;

  if (normalizedScore >= 70) {
    return VERDICTS.PHISHING;
  }
  if (normalizedScore >= 35) {
    return VERDICTS.SUSPICIOUS;
  }
  return VERDICTS.SAFE;
}

/**
 * Format a confidence or risk percentage (`0..1` or `0..100`) for display.
 * @param {number | null | undefined} value
 * @returns {string}
 */
export function formatConfidence(value) {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    return 'N/A';
  }
  const pct = value >= 0 && value <= 1 ? value * 100 : value;
  const clamped = Math.max(0, Math.min(100, pct));
  return `${Math.round(clamped)}%`;
}

const AUTH_POSTURE_META = Object.freeze({
  pass: { status: 'pass', label: 'Pass', toneClass: 'text-cyber-safe' },
  fail: { status: 'fail', label: 'Fail', toneClass: 'text-cyber-danger' },
  softfail: { status: 'softfail', label: 'Soft Fail', toneClass: 'text-cyber-warn' },
  neutral: { status: 'neutral', label: 'Neutral', toneClass: 'text-cyber-warn' },
  none: { status: 'none', label: 'Not Configured', toneClass: 'text-cyber-muted' },
  unavailable: { status: 'unavailable', label: 'Unavailable (No Headers)', toneClass: 'text-cyber-muted' },
});

/**
 * Map SPF/DKIM/DMARC authentication check values while keeping missing evidence
 * clearly distinct from verified pass/fail results.
 * @param {string | null | undefined} status
 */
export function getAuthPostureMeta(status) {
  if (typeof status !== 'string') {
    return AUTH_POSTURE_META.unavailable;
  }
  const key = status.trim().toLowerCase();
  return AUTH_POSTURE_META[key] || AUTH_POSTURE_META.unavailable;
}
