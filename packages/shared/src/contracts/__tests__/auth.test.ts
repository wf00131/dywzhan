import { describe, expect, it } from 'vitest';

import { emailRequestRequestSchema, emailVerifyRequestSchema } from '../api/auth.js';

describe('emailRequestRequestSchema', () => {
  it('lowercases email', () => {
    const v = emailRequestRequestSchema.parse({ email: 'TEST@Example.com' });
    expect(v.email).toBe('test@example.com');
  });

  it('rejects malformed email', () => {
    expect(() => emailRequestRequestSchema.parse({ email: 'nope' })).toThrow();
  });
});

describe('emailVerifyRequestSchema', () => {
  it('accepts 6-digit code', () => {
    const v = emailVerifyRequestSchema.parse({ email: 'a@b.com', code: '123456' });
    expect(v.code).toBe('123456');
  });

  it('rejects 5 digits', () => {
    expect(() => emailVerifyRequestSchema.parse({ email: 'a@b.com', code: '12345' })).toThrow();
  });

  it('rejects letters', () => {
    expect(() => emailVerifyRequestSchema.parse({ email: 'a@b.com', code: '12345a' })).toThrow();
  });
});
