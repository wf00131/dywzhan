/**
 * @nebula/shared/utils barrel.
 *
 * Pure, dependency-free helpers. They MUST stay free of:
 *   - Network calls
 *   - DB access
 *   - File system I/O
 *   - Process / env reads (callers inject what's needed)
 *
 * This keeps them safe to call from any runtime — Edge, Node, browser, Worker.
 */
export * from './fingerprint.js';
export * from './hmac.js';
export * from './slug.js';
export * from './time.js';

/** Reserved no-op (kept to preserve historical exports during P1 skeleton). */
export const noop = (): void => {};
