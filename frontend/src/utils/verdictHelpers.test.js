import { describe, expect, it } from 'vitest';
import {
  VERDICTS,
  formatConfidence,
  getAuthPostureMeta,
  getVerdictFromScore,
  getVerdictMeta,
  normalizeVerdict,
} from './verdictHelpers';

describe('verdictHelpers', () => {
  it('normalizes known verdict aliases and falls back to UNKNOWN', () => {
    expect(normalizeVerdict('safe')).toBe(VERDICTS.SAFE);
    expect(normalizeVerdict('Legitimate')).toBe(VERDICTS.SAFE);
    expect(normalizeVerdict('suspicious')).toBe(VERDICTS.SUSPICIOUS);
    expect(normalizeVerdict('malicious')).toBe(VERDICTS.PHISHING);
    expect(normalizeVerdict('PHISHING')).toBe(VERDICTS.PHISHING);
    expect(normalizeVerdict(null)).toBe(VERDICTS.UNKNOWN);
    expect(normalizeVerdict('other')).toBe(VERDICTS.UNKNOWN);
  });

  it('returns semantic metadata for each verdict', () => {
    expect(getVerdictMeta('safe').textClass).toBe('text-cyber-safe');
    expect(getVerdictMeta('suspicious').textClass).toBe('text-cyber-warn');
    expect(getVerdictMeta('phishing').textClass).toBe('text-cyber-danger');
    expect(getVerdictMeta(undefined).label).toBe('Unavailable');
  });

  it('derives verdict from numeric scores and handles missing values honestly', () => {
    expect(getVerdictFromScore(10)).toBe(VERDICTS.SAFE);
    expect(getVerdictFromScore(0.2)).toBe(VERDICTS.SAFE);
    expect(getVerdictFromScore(50)).toBe(VERDICTS.SUSPICIOUS);
    expect(getVerdictFromScore(0.55)).toBe(VERDICTS.SUSPICIOUS);
    expect(getVerdictFromScore(85)).toBe(VERDICTS.PHISHING);
    expect(getVerdictFromScore(0.9)).toBe(VERDICTS.PHISHING);
    expect(getVerdictFromScore(null)).toBe(VERDICTS.UNKNOWN);
    expect(getVerdictFromScore(Number.NaN)).toBe(VERDICTS.UNKNOWN);
  });

  it('formats confidence percentages without fabricating missing values', () => {
    expect(formatConfidence(0.94)).toBe('94%');
    expect(formatConfidence(72)).toBe('72%');
    expect(formatConfidence(120)).toBe('100%');
    expect(formatConfidence(null)).toBe('N/A');
  });

  it('distinguishes verified auth checks from unavailable headers', () => {
    expect(getAuthPostureMeta('pass').label).toBe('Pass');
    expect(getAuthPostureMeta('fail').label).toBe('Fail');
    expect(getAuthPostureMeta('unavailable').label).toBe('Unavailable (No Headers)');
    expect(getAuthPostureMeta(undefined).status).toBe('unavailable');
  });
});
