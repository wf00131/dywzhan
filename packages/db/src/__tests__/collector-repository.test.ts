/**
 * CollectorRepository integration test.
 *
 * Validates lifecycle: create → recordRun → cool → uncool → eligible-list filter.
 */
import { afterAll, expect, it } from 'vitest';

import { PrismaCollectorRepository } from '../repository/collector-repository.js';

import { describeDb, prisma } from './helpers.js';

const repo = new PrismaCollectorRepository(prisma);
const TEST_PREFIX = `__test_collector_${Date.now()}`;

afterAll(async () => {
  await prisma.collector.deleteMany({ where: { name: { startsWith: TEST_PREFIX } } });
});

describeDb('CollectorRepository', () => {
  it('seed demo collector is disabled (so it never runs)', async () => {
    const demo = await repo.byId('demo-seed-collector');
    expect(demo).not.toBeNull();
    expect(demo?.enabled).toBe(false);
  });

  it('listEligible excludes disabled collectors', async () => {
    const eligible = await repo.listEligible();
    expect(eligible.find((c) => c.id === 'demo-seed-collector')).toBeUndefined();
  });

  it('create + recordRun decays successRate on failure', async () => {
    const c = await repo.create({
      name: `${TEST_PREFIX}-A`,
      apiUrl: 'https://example.invalid/api',
      enabled: true,
      weight: 10,
    });
    expect(c.successRate).toBe(1);

    await repo.recordRun(c.id, { success: false, error: 'timeout' });
    const after1 = await repo.byId(c.id);
    expect(after1!.successRate).toBeLessThan(1);
    expect(after1!.lastError).toBe('timeout');

    // Two more failures push it further down
    await repo.recordRun(c.id, { success: false, error: 'timeout' });
    await repo.recordRun(c.id, { success: false, error: 'timeout' });
    const after3 = await repo.byId(c.id);
    expect(after3!.successRate).toBeLessThan(after1!.successRate);
  });

  it('cool + uncool toggles eligibility', async () => {
    const c = await repo.create({
      name: `${TEST_PREFIX}-B`,
      apiUrl: 'https://example.invalid/api',
      enabled: true,
      weight: 10,
    });

    const future = new Date(Date.now() + 1000 * 60 * 60); // 1 hour from now
    await repo.cool(c.id, future);
    let eligible = await repo.listEligible();
    expect(eligible.find((x) => x.id === c.id)).toBeUndefined();

    await repo.uncool(c.id);
    eligible = await repo.listEligible();
    expect(eligible.find((x) => x.id === c.id)).toBeDefined();
  });

  it('recordRun with insertedDelta increments totalCount', async () => {
    const c = await repo.create({
      name: `${TEST_PREFIX}-C`,
      apiUrl: 'https://example.invalid/api',
      enabled: true,
    });
    await repo.recordRun(c.id, { success: true, insertedDelta: 5 });
    await repo.recordRun(c.id, { success: true, insertedDelta: 3 });
    const reloaded = await repo.byId(c.id);
    expect(reloaded!.totalCount).toBe(8);
  });
});
