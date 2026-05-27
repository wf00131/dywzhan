/**
 * Test helpers — single shared Prisma client + DB-availability gate.
 *
 * `describeDb(name, fn)` is a vitest `describe` wrapper that skips the entire
 * suite when DATABASE_URL is unset. CI without Postgres stays green; local
 * `pnpm infra:up` enables the tests.
 */
import { afterAll, describe } from 'vitest';

import { prisma } from '../client.js';

const HAS_DB = Boolean(process.env.DATABASE_URL);

export function describeDb(name: string, fn: () => void): void {
  if (HAS_DB) {
    describe(name, fn);
  } else {
    describe.skip(name, fn);
  }
}

export { prisma };

afterAll(async () => {
  if (HAS_DB) await prisma.$disconnect();
});
