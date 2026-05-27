/**
 * Nebula Cinema · Prisma client singleton.
 *
 * Why singleton:
 *  - Next.js dev mode hot-reloads server modules; without guarding, each reload
 *    spawns a new PrismaClient and the connection pool explodes.
 *  - Workers run as long-lived processes; one shared instance is correct.
 *
 * Why not export PrismaClient directly to consumers:
 *  - All business code accesses the DB through Repository abstractions
 *    (see ./repository/index.ts and @nebula/shared/contracts/repository).
 *  - The raw `prisma` export here is reserved for transaction blocks, raw SQL
 *    escape hatches, and Repository implementations.
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type { PrismaClient } from '@prisma/client';
