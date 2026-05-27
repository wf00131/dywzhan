import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Integration tests hit a live Postgres at DATABASE_URL.
    // Without it, every test in this package becomes a no-op (skipped) so
    // CI without a DB stays green; locally `pnpm infra:up` enables them.
    testTimeout: 20_000,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } }, // serialize to avoid cross-test contention
  },
});
