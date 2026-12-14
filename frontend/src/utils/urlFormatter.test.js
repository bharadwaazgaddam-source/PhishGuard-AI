import { describe, expect, it } from 'vitest';
import { defangUrl, parseUrlSafely, refangUrl, truncateUrl } from './urlFormatter';

describe('urlFormatter', () => {
  it('defangs and refangs URLs without executing them', () => {
    const raw = 'https://login.example.com/auth?next=1';
    const defanged = defangUrl(raw);
    expect(defanged).toBe('hxxps://login[.]example[.]com/auth?next=1');
    expect(refangUrl(defanged)).toBe(raw);
  });

  it('parses valid, defanged, IP-based, and punycode URLs safely', () => {
    const punycode = parseUrlSafely('hxxps://xn--pple-43d[.]example/login');
    expect(punycode.valid).toBe(true);
    expect(punycode.hasPunycode).toBe(true);
    expect(punycode.hostname).toBe('xn--pple-43d.example');

    const ipHost = parseUrlSafely('http://192.0.2.10:8080/check');
    expect(ipHost.valid).toBe(true);
    expect(ipHost.isIpHost).toBe(true);
    expect(ipHost.port).toBe('8080');
  });

  it('never throws on empty or malformed URLs', () => {
    expect(parseUrlSafely('').valid).toBe(false);
    expect(parseUrlSafely(null).valid).toBe(false);
    expect(parseUrlSafely('http://[::1').valid).toBe(false);
  });

  it('truncates long URLs cleanly', () => {
    const url = 'hxxps://example[.]com/very/long/path/that/should/be/truncated';
    expect(truncateUrl(url, 25)).toBe('hxxps://example[.]com/...');
    expect(truncateUrl('hxxps://a[.]b', 25)).toBe('hxxps://a[.]b');
  });
});
