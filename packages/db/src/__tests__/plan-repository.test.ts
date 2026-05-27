/**
 * PlanRepository integration test.
 *
 * Validates seeded data and the upsert-by-code path.
 */
import { afterAll, expect, it } from 'vitest';

import { PrismaPlanRepository } from '../repository/plan-repository.js';

import { describeDb, prisma } from './helpers.js';

const repo = new PrismaPlanRepository(prisma);
const TEST_CODE = `__TEST_PLAN_${Date.now()}__`;

afterAll(async () => {
  await prisma.plan.deleteMany({ where: { code: TEST_CODE } });
});

describeDb('PlanRepository', () => {
  it('byCode finds the seeded FREE plan', async () => {
    const plan = await repo.byCode('FREE');
    expect(plan).not.toBeNull();
    expect(plan?.isDefault).toBe(true);
    expect(plan?.priceUSD).toBe('0');
  });

  it('defaultPlan returns FREE', async () => {
    const plan = await repo.defaultPlan();
    expect(plan?.code).toBe('FREE');
  });

  it('listEnabled returns 5 seeded plans in order', async () => {
    const plans = await repo.listEnabled();
    expect(plans.length).toBeGreaterThanOrEqual(5);
    const codes = plans.map((p) => p.code);
    expect(codes).toContain('FREE');
    expect(codes).toContain('LIFETIME');
    // ordering ascending
    const orders = plans.map((p) => p.order);
    const sorted = [...orders].sort((a, b) => a - b);
    expect(orders).toEqual(sorted);
  });

  it('upsertByCode creates and then updates idempotently', async () => {
    const features = {
      adFree: true,
      maxQuality: '1080p' as const,
      maxDevices: 2,
      offlineDownload: false,
      preRollSkip: true,
      danmakuPrivilege: false,
      earlyAccess: false,
    };

    const created = await repo.upsertByCode(TEST_CODE, {
      code: TEST_CODE,
      name: 'Test',
      description: null,
      priceUSD: '1.99',
      priceCNY: null,
      durationDays: 7,
      features,
      enabled: true,
      isDefault: false,
      order: 999,
    });
    expect(created.code).toBe(TEST_CODE);
    expect(created.priceUSD).toBe('1.99');

    const updated = await repo.upsertByCode(TEST_CODE, {
      code: TEST_CODE,
      name: 'Test (renamed)',
      description: null,
      priceUSD: '2.99',
      priceCNY: null,
      durationDays: 14,
      features,
      enabled: true,
      isDefault: false,
      order: 999,
    });
    expect(updated.id).toBe(created.id);
    expect(updated.name).toBe('Test (renamed)');
    expect(updated.priceUSD).toBe('2.99');
    expect(updated.durationDays).toBe(14);
  });
});
