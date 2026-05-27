/**
 * Repository contracts barrel.
 *
 * Adding a new contract:
 *   1. Create xxx-repository.ts in this directory.
 *   2. Re-export it here.
 *   3. Implement in @nebula/db/src/repository/.
 *
 * Business code imports ONLY from this barrel:
 *   import type { VodRepository } from '@nebula/shared/contracts';
 */
export * from './common.js';
export * from './vod-repository.js';
export * from './user-repository.js';
export * from './collector-repository.js';
export * from './plan-repository.js';
export * from './setting-repository.js';
