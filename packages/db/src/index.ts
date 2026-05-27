/**
 * Nebula Cinema · @nebula/db barrel.
 *
 * Re-exports:
 *  - The Prisma singleton (`prisma`)
 *  - All Prisma-generated types (Vod, User, Plan, ... + enums)
 *  - All Repository implementations
 *
 * IMPORTANT: Application code should depend on Repository abstractions
 * (defined in @nebula/shared/contracts/repository), not on `prisma` directly.
 * Direct `prisma` access is reserved for Repository implementations and
 * transaction blocks that span multiple aggregates.
 */
export { prisma } from './client.js';
export type { PrismaClient } from './client.js';
export * from '@prisma/client';
export * from './repository/index.js';
