/**
 * @nebula/shared/constants barrel.
 */
export * from './error-codes.js';

export const APP_NAME = 'Nebula Cinema';
export const APP_VERSION = '0.1.0';

/** Z-index scale (must match docs/01-frontend-design.md §七). */
export const Z_INDEX = {
  bg: -10,
  content: 10,
  nav: 40,
  modal: 50,
  toast: 60,
} as const;

/** Pagination defaults — the BFF and Repository layers honor these. */
export const PAGINATION = {
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;

/** Auth flow timeouts. Override per-deployment via Setting. */
export const AUTH_DEFAULTS = {
  codeTtlSeconds: 300,
  rateLimitPerMinute: 1,
  codeLength: 6,
} as const;

/** Proxy token defaults — the Cloudflare Worker validates against these. */
export const PROXY_DEFAULTS = {
  tokenTtlSeconds: 6 * 60 * 60, // 6 hours
} as const;
