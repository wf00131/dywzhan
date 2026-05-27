/**
 * Nebula Cinema · Shared barrel.
 *
 * Re-exports all stable subpaths. Apps are encouraged to import from the
 * narrow subpath (e.g. `@nebula/shared/contracts`) rather than this root,
 * but the root re-export keeps simple cases ergonomic.
 *
 * Real contracts / errors / utils land progressively in P3+.
 */

export * from './contracts/index.js';
export * from './constants/index.js';
export * from './errors/index.js';
export * from './utils/index.js';
