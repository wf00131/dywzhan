/**
 * Domain error classes.
 *
 * Why a class hierarchy:
 *   - The BFF translates these to HTTP status codes via the `httpStatus` field.
 *   - Workers translate them to job-failure log entries.
 *   - The realtime server translates them to WS error frames.
 *
 * Usage:
 *   throw new NotFoundError('Vod not found', { code: ERROR_CODES.VOD_NOT_FOUND });
 *   throw new RateLimitError('Too many login attempts', { retryAfterSec: 60 });
 *
 * Validation errors should use ZodError directly; the API layer's response
 * helper unwraps them into `VALIDATION_FAILED`.
 */
import { ERROR_CODES, type ErrorCode } from '../constants/error-codes.js';

export interface NebulaErrorOptions {
  code?: ErrorCode;
  /** Optional underlying error for `cause` chaining. */
  cause?: unknown;
  /** Domain-specific extras (retryAfter, conflicting field, etc.). */
  meta?: Record<string, unknown>;
}

export class NebulaError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly meta: Record<string, unknown>;

  constructor(message: string, httpStatus: number, options: NebulaErrorOptions = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = options.code ?? ERROR_CODES.INTERNAL;
    this.httpStatus = httpStatus;
    this.meta = options.meta ?? {};
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }

  toJSON(): { code: ErrorCode; message: string; meta: Record<string, unknown> } {
    return { code: this.code, message: this.message, meta: this.meta };
  }
}

// ----- 4xx -----

export class ValidationError extends NebulaError {
  constructor(message = 'Validation failed', options: NebulaErrorOptions = {}) {
    super(message, 400, { code: ERROR_CODES.VALIDATION_FAILED, ...options });
  }
}

export class AuthError extends NebulaError {
  constructor(message = 'Authentication required', options: NebulaErrorOptions = {}) {
    super(message, 401, { code: ERROR_CODES.AUTH_REQUIRED, ...options });
  }
}

export class PermissionError extends NebulaError {
  constructor(message = 'Permission denied', options: NebulaErrorOptions = {}) {
    super(message, 403, { code: ERROR_CODES.PERMISSION_DENIED, ...options });
  }
}

export class NotFoundError extends NebulaError {
  constructor(message = 'Not found', options: NebulaErrorOptions = {}) {
    super(message, 404, { code: ERROR_CODES.NOT_FOUND, ...options });
  }
}

export class ConflictError extends NebulaError {
  constructor(message = 'Conflict', options: NebulaErrorOptions = {}) {
    super(message, 409, options);
  }
}

export class RateLimitError extends NebulaError {
  /** retryAfterSec → exposed as Retry-After header by the BFF. */
  constructor(
    message = 'Rate limited',
    options: NebulaErrorOptions & { retryAfterSec?: number } = {},
  ) {
    const meta = { ...options.meta };
    if (options.retryAfterSec !== undefined) {
      meta.retryAfterSec = options.retryAfterSec;
    }
    super(message, 429, {
      code: ERROR_CODES.RATE_LIMITED,
      ...options,
      meta,
    });
  }
}

// ----- 5xx / external -----

export class ParseFailedError extends NebulaError {
  constructor(message = 'Parse failed', options: NebulaErrorOptions = {}) {
    super(message, 502, { code: ERROR_CODES.PARSE_FAILED, ...options });
  }
}

export class ExternalServiceError extends NebulaError {
  constructor(message = 'External service unavailable', options: NebulaErrorOptions = {}) {
    super(message, 502, options);
  }
}

export class InternalError extends NebulaError {
  constructor(message = 'Internal error', options: NebulaErrorOptions = {}) {
    super(message, 500, { code: ERROR_CODES.INTERNAL, ...options });
  }
}
