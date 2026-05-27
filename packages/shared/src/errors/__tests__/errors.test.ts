import { describe, expect, it } from 'vitest';

import { ERROR_CODES } from '../../constants/error-codes.js';
import {
  AuthError,
  ConflictError,
  ExternalServiceError,
  InternalError,
  NebulaError,
  NotFoundError,
  ParseFailedError,
  PermissionError,
  RateLimitError,
  ValidationError,
} from '../index.js';

describe('NebulaError', () => {
  it('defaults to INTERNAL code when no code provided', () => {
    const e = new NebulaError('boom', 500);
    expect(e.code).toBe(ERROR_CODES.INTERNAL);
    expect(e.httpStatus).toBe(500);
  });

  it('uses class name for `name`', () => {
    expect(new ValidationError().name).toBe('ValidationError');
    expect(new AuthError().name).toBe('AuthError');
  });

  it('toJSON serializes without leaking stack', () => {
    const e = new NotFoundError('vod not found', { meta: { vodId: 'abc' } });
    const j = e.toJSON();
    expect(j).toEqual({
      code: ERROR_CODES.NOT_FOUND,
      message: 'vod not found',
      meta: { vodId: 'abc' },
    });
  });

  it('preserves the cause chain', () => {
    const cause = new Error('root');
    const e = new InternalError('wrapped', { cause });
    expect((e as { cause?: unknown }).cause).toBe(cause);
  });
});

describe('Default httpStatus per subclass', () => {
  it('matches expected HTTP semantics', () => {
    expect(new ValidationError().httpStatus).toBe(400);
    expect(new AuthError().httpStatus).toBe(401);
    expect(new PermissionError().httpStatus).toBe(403);
    expect(new NotFoundError().httpStatus).toBe(404);
    expect(new ConflictError().httpStatus).toBe(409);
    expect(new RateLimitError().httpStatus).toBe(429);
    expect(new InternalError().httpStatus).toBe(500);
    expect(new ExternalServiceError().httpStatus).toBe(502);
    expect(new ParseFailedError().httpStatus).toBe(502);
  });
});

describe('RateLimitError', () => {
  it('exposes retryAfterSec via meta', () => {
    const e = new RateLimitError('slow down', { retryAfterSec: 30 });
    expect(e.meta.retryAfterSec).toBe(30);
  });

  it('omits retryAfterSec when not provided', () => {
    const e = new RateLimitError();
    expect(e.meta.retryAfterSec).toBeUndefined();
  });
});

describe('Default error codes', () => {
  it('AuthError → AUTH.REQUIRED', () => {
    expect(new AuthError().code).toBe(ERROR_CODES.AUTH_REQUIRED);
  });

  it('PermissionError → PERMISSION.DENIED', () => {
    expect(new PermissionError().code).toBe(ERROR_CODES.PERMISSION_DENIED);
  });

  it('ValidationError → SYSTEM.VALIDATION_FAILED', () => {
    expect(new ValidationError().code).toBe(ERROR_CODES.VALIDATION_FAILED);
  });

  it('Override code via options', () => {
    const e = new NotFoundError('Vod not found', { code: ERROR_CODES.VOD_NOT_FOUND });
    expect(e.code).toBe(ERROR_CODES.VOD_NOT_FOUND);
    expect(e.httpStatus).toBe(404);
  });
});
