/**
 * Contracts barrel — public API of @nebula/shared/contracts.
 *
 * - `./api/*`        Zod request/response schemas for HTTP endpoints
 * - `./repository/*` Repository abstraction interfaces (data layer)
 *
 * Both branches are stable: contract changes follow the migration discipline
 * in docs/04-data-model.md §12 (no removal, additive only across releases).
 */
export * from './api/index.js';
export * from './repository/index.js';
