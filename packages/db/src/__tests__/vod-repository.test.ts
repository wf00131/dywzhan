/**
 * VodRepository integration test.
 *
 * Verifies dedup-by-fingerprint, soft delete, and hot bumping.
 */
import { createHash } from 'node:crypto';

import { afterAll, expect, it } from 'vitest';

import { PrismaVodRepository } from '../repository/vod-repository.js';

import { describeDb, prisma } from './helpers.js';

const repo = new PrismaVodRepository(prisma);
const TEST_PREFIX = `__test_vod_${Date.now()}`;

function fp(title: string): string {
  return createHash('sha1').update(`${TEST_PREFIX}:${title}`).digest('hex');
}

afterAll(async () => {
  await prisma.vod.deleteMany({ where: { slug: { startsWith: TEST_PREFIX } } });
});

describeDb('VodRepository', () => {
  it('seeded "三体" exists and is published', async () => {
    const v = await repo.bySlug('three-body-2023');
    expect(v).not.toBeNull();
    expect(v?.isPublished).toBe(true);
    expect(v?.type).toBe('SERIES');
  });

  it('listLatest returns published Vods, newest first', async () => {
    const list = await repo.listLatest(undefined, 10);
    expect(list.length).toBeGreaterThan(0);
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1]!.createdAt.getTime()).toBeGreaterThanOrEqual(list[i]!.createdAt.getTime());
    }
  });

  it('listHot returns Vods sorted by hot desc', async () => {
    const list = await repo.listHot(undefined, 10);
    expect(list.length).toBeGreaterThan(0);
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1]!.hot).toBeGreaterThanOrEqual(list[i]!.hot);
    }
  });

  it('create + byFingerprint roundtrip', async () => {
    const fingerprint = fp('hello-world');
    const created = await repo.create({
      slug: `${TEST_PREFIX}-1`,
      title: 'Test Movie',
      year: 2026,
      type: 'MOVIE',
      fingerprint,
    });
    const found = await repo.byFingerprint(fingerprint);
    expect(found?.id).toBe(created.id);
  });

  it('softDelete hides Vod from default reads', async () => {
    const fingerprint = fp('to-be-deleted');
    const v = await repo.create({
      slug: `${TEST_PREFIX}-2`,
      title: 'Doomed',
      year: 2026,
      type: 'MOVIE',
      fingerprint,
    });
    await repo.softDelete(v.id);

    expect(await repo.byId(v.id)).toBeNull();
    expect(await repo.bySlug(`${TEST_PREFIX}-2`)).toBeNull();

    // includeDeleted bypasses the filter
    const list = await repo.list({ includeDeleted: true, page: 1, pageSize: 50 });
    const found = list.items.find((x) => x.id === v.id);
    expect(found).toBeDefined();
  });

  it('bumpHot increments cumulatively', async () => {
    const fingerprint = fp('hot-test');
    const v = await repo.create({
      slug: `${TEST_PREFIX}-3`,
      title: 'Hot Test',
      year: 2026,
      type: 'MOVIE',
      fingerprint,
    });
    await repo.bumpHot(v.id, 1.5);
    await repo.bumpHot(v.id, 2.5);
    const reloaded = await repo.byId(v.id);
    expect(reloaded?.hot).toBeCloseTo(4, 5);
  });
});
