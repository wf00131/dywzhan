/**
 * UserRepository integration test.
 *
 * Verifies the magic-code-friendly `ensureByEmail` upsert path and soft-delete
 * email rewriting.
 */
import { afterAll, expect, it } from 'vitest';

import { PrismaUserRepository } from '../repository/user-repository.js';

import { describeDb, prisma } from './helpers.js';

const repo = new PrismaUserRepository(prisma);
const TEST_EMAIL = `test-${Date.now()}@nebula.local`;

afterAll(async () => {
  // Clean only this test's user (the original email or the rewritten "deleted-…" form).
  await prisma.user.deleteMany({
    where: {
      OR: [
        { email: TEST_EMAIL },
        { email: TEST_EMAIL.toLowerCase() },
        { email: { startsWith: 'deleted-', endsWith: '@nebula.local' } },
      ],
    },
  });
});

describeDb('UserRepository', () => {
  it('seeded admin user exists with super role', async () => {
    const admin = await repo.byEmail('admin@nebula.local');
    expect(admin).not.toBeNull();
    expect(admin?.roleId).toBe('super');
  });

  it('ensureByEmail creates a new user on first call', async () => {
    const u = await repo.ensureByEmail(TEST_EMAIL);
    expect(u.email).toBe(TEST_EMAIL);
    expect(u.roleId).toBe('user');
    expect(u.emailVerified).toBeInstanceOf(Date);
    expect(u.deletedAt).toBeNull();
  });

  it('ensureByEmail returns same user on repeated call (idempotent)', async () => {
    const a = await repo.ensureByEmail(TEST_EMAIL);
    const b = await repo.ensureByEmail(TEST_EMAIL);
    expect(b.id).toBe(a.id);
  });

  it('ensureByEmail normalizes case', async () => {
    const a = await repo.ensureByEmail(TEST_EMAIL);
    const b = await repo.ensureByEmail(TEST_EMAIL.toUpperCase());
    expect(b.id).toBe(a.id);
    expect(b.email).toBe(TEST_EMAIL); // stays lowercased
  });

  it('softDelete frees email by rewriting it', async () => {
    const u = await repo.ensureByEmail(TEST_EMAIL);
    await repo.softDelete(u.id);
    const reloaded = await repo.byId(u.id);
    expect(reloaded?.deletedAt).not.toBeNull();
    expect(reloaded?.email).toMatch(/^deleted-/);
    // Original email is now free for re-registration
    const fresh = await repo.byEmail(TEST_EMAIL);
    expect(fresh).toBeNull();
  });
});
