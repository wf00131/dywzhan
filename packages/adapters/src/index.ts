/**
 * Nebula Cinema · Adapters barrel.
 *
 * Each adapter family has its own subpath; this root re-exports all of them
 * for ergonomic imports. Real implementations land in P5 / P7 / P10.
 */

export * from './source/index.js';
export * from './player/index.js';
export * from './payment/index.js';
export * from './parser/index.js';
