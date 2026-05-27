import { describe, expect, it } from 'vitest';

import { buildProxyTokenPayload, hmacSign, hmacVerify } from '../hmac.js';

describe('hmacSign + hmacVerify', () => {
  const secret = 'test-secret-very-long-string';

  it('produces deterministic hex output', () => {
    const a = hmacSign({ secret, payload: 'hello' });
    const b = hmacSign({ secret, payload: 'hello' });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('different secrets produce different signatures', () => {
    expect(hmacSign({ secret: 'a', payload: 'p' })).not.toBe(
      hmacSign({ secret: 'b', payload: 'p' }),
    );
  });

  it('verify accepts a matching signature', () => {
    const sig = hmacSign({ secret, payload: 'hello' });
    expect(hmacVerify({ secret, payload: 'hello', signature: sig })).toBe(true);
  });

  it('verify rejects a tampered payload', () => {
    const sig = hmacSign({ secret, payload: 'hello' });
    expect(hmacVerify({ secret, payload: 'hello!', signature: sig })).toBe(false);
  });

  it('verify rejects a tampered secret', () => {
    const sig = hmacSign({ secret, payload: 'hello' });
    expect(hmacVerify({ secret: 'other', payload: 'hello', signature: sig })).toBe(false);
  });

  it('verify rejects a length mismatch without throwing', () => {
    expect(hmacVerify({ secret, payload: 'hello', signature: 'short' })).toBe(false);
  });

  it('base64url encoding produces a different but valid signature', () => {
    const hex = hmacSign({ secret, payload: 'p' });
    const b64 = hmacSign({ secret, payload: 'p', encoding: 'base64url' });
    expect(b64).not.toBe(hex);
    expect(hmacVerify({ secret, payload: 'p', signature: b64, encoding: 'base64url' })).toBe(true);
  });
});

describe('buildProxyTokenPayload', () => {
  it('separates fields with LF', () => {
    const p = buildProxyTokenPayload({
      url: 'https://example.com/a.m3u8',
      expiresAt: 1000,
      sessionId: 'sid-1',
    });
    expect(p).toBe('https://example.com/a.m3u8\n1000\nsid-1');
  });

  it('two distinct sessionIds produce different payloads', () => {
    const a = buildProxyTokenPayload({ url: 'u', expiresAt: 1, sessionId: 'a' });
    const b = buildProxyTokenPayload({ url: 'u', expiresAt: 1, sessionId: 'b' });
    expect(a).not.toBe(b);
  });
});
