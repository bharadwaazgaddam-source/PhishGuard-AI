/**
 * Clearly labelled simulated demo data for Phase 1 UI previews and empty-state demos.
 *
 * IMPORTANT:
 * - These records are SIMULATED placeholders and MUST NOT be presented as live scan
 *   results, real ML evaluation metrics, or verified email authentication checks.
 * - All URLs use defanged `.example` domains to preserve the zero-execution policy.
 */

export const IS_SIMULATED_DEMO_DATA = true;

export const DEMO_DATA_DISCLAIMER =
  'Simulated Demo Data — illustrative samples only, not live ML predictions or real threat telemetry.';

export const SIMULATED_SUMMARY_STATS = Object.freeze({
  isSimulated: true,
  totalScans: 142,
  phishingCount: 38,
  suspiciousCount: 29,
  safeCount: 75,
  avgRiskScore: 34,
});

export const SIMULATED_TREND_SERIES = Object.freeze([
  { date: '2026-12-08', safe: 11, suspicious: 4, phishing: 5, isSimulated: true },
  { date: '2026-12-09', safe: 9, suspicious: 5, phishing: 6, isSimulated: true },
  { date: '2026-12-10', safe: 13, suspicious: 3, phishing: 4, isSimulated: true },
  { date: '2026-12-11', safe: 10, suspicious: 6, phishing: 8, isSimulated: true },
  { date: '2026-12-12', safe: 14, suspicious: 4, phishing: 5, isSimulated: true },
  { date: '2026-12-13', safe: 8, suspicious: 3, phishing: 4, isSimulated: true },
  { date: '2026-12-14', safe: 10, suspicious: 4, phishing: 6, isSimulated: true },
]);

export const SIMULATED_RECENT_SCANS = Object.freeze([
  {
    id: 'demo-scan-001',
    isSimulated: true,
    sourceType: 'eml',
    subject: '[SIMULATED] Urgent: Verify your corporate payroll credentials',
    sender: 'payroll-notice@corp-verify[.]example',
    verdict: 'PHISHING',
    riskScore: 92,
    confidence: 0.94,
    urls: ['hxxps://login-payroll-verify[.]example/session'],
    authPosture: {
      spf: 'fail',
      dkim: 'fail',
      dmarc: 'fail',
    },
    createdAt: '2026-12-14T10:15:00Z',
  },
  {
    id: 'demo-scan-002',
    isSimulated: true,
    sourceType: 'text',
    subject: '[SIMULATED] Shared document notification',
    sender: 'noreply@docs-share[.]example',
    verdict: 'SUSPICIOUS',
    riskScore: 54,
    confidence: 0.68,
    urls: ['hxxps://docs-share[.]example/view?id=demo'],
    authPosture: {
      spf: 'unavailable',
      dkim: 'unavailable',
      dmarc: 'unavailable',
    },
    createdAt: '2026-12-14T09:40:00Z',
  },
  {
    id: 'demo-scan-003',
    isSimulated: true,
    sourceType: 'eml',
    subject: '[SIMULATED] Weekly Engineering Digest',
    sender: 'digest@engineering[.]example',
    verdict: 'SAFE',
    riskScore: 8,
    confidence: 0.96,
    urls: ['hxxps://intranet[.]example/digest'],
    authPosture: {
      spf: 'pass',
      dkim: 'pass',
      dmarc: 'pass',
    },
    createdAt: '2026-12-14T08:05:00Z',
  },
]);
