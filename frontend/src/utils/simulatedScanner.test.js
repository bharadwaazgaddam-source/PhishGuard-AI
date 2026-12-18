import { describe, expect, it } from 'vitest';
import {
  SIMULATED_URL_DISCLAIMER,
  simulateUrlScan,
} from './simulatedScanner';

describe('simulateUrlScan', () => {
  it('rejects empty or unparseable URL strings without network calls', () => {
    expect(simulateUrlScan('')).toEqual({
      ok: false,
      error: 'Enter a URL string to inspect its structure.',
    });
    expect(simulateUrlScan('   ')).toEqual({
      ok: false,
      error: 'Enter a URL string to inspect its structure.',
    });
    expect(simulateUrlScan('http://')).toEqual({
      ok: false,
      error: 'Unable to parse URL structure. Provide a valid hostname or URL.',
    });
  });

  it('rejects dangerous and unsupported URL schemes', () => {
    const schemes = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
      'ftp://files.example/archive.zip',
    ];
    for (const url of schemes) {
      expect(simulateUrlScan(url)).toEqual({
        ok: false,
        error:
          'Unsupported URL scheme. Only HTTP and HTTPS URLs are supported for passive inspection.',
      });
    }
  });

  it('accepts HTTP, HTTPS, and defanged hxxp/hxxps URLs and returns parsedUrl structure', () => {
    const res = simulateUrlScan('hxxps://portal[.]example/auth/login');
    expect(res.ok).toBe(true);
    expect(res.scan.parsedUrl).toEqual({
      defanged: 'hxxps://portal[.]example/auth/login',
      hostname: 'portal.example',
      protocol: 'https:',
      pathname: '/auth/login',
      isIpHost: false,
      hasPunycode: false,
    });
  });

  it('produces deterministic simulated output with defanged URL and unavailable auth posture', () => {
    const first = simulateUrlScan('http://192.0.2.42/login/verify');
    const second = simulateUrlScan('http://192.0.2.42/login/verify');

    expect(first.ok).toBe(true);
    expect(first.scan.isSimulated).toBe(true);
    expect(first.scan.disclaimer).toBe(SIMULATED_URL_DISCLAIMER);
    expect(first.scan.urls[0]).toBe('hxxp://192[.]0[.]2[.]42/login/verify');
    expect(first.scan.authPosture).toEqual({
      spf: 'unavailable',
      dkim: 'unavailable',
      dmarc: 'unavailable',
    });
    expect(first.scan.riskScore).toBe(second.scan.riskScore);
    expect(first.scan.verdict).toBe(second.scan.verdict);
  });

  it('flags punycode and @ obfuscation signals', () => {
    const res = simulateUrlScan('https://user@xn--pple-43d.example/account');
    expect(res.ok).toBe(true);
    const ids = res.scan.indicators.map((i) => i.id);
    expect(ids).toContain('punycode');
    expect(ids).toContain('at-symbol');
  });
});
