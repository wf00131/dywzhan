/**
 * SettingRepository integration test.
 */
import { afterAll, expect, it } from 'vitest';

import { PrismaSettingRepository } from '../repository/setting-repository.js';

import { describeDb, prisma } from './helpers.js';

const repo = new PrismaSettingRepository(prisma);
const TEST_KEY = `__test.kv.${Date.now()}`;

afterAll(async () => {
  await prisma.setting.deleteMany({ where: { key: { startsWith: '__test.kv.' } } });
});

describeDb('SettingRepository', () => {
  it('seeded site.name is readable', async () => {
    const v = await repo.get<string>('site.name');
    expect(v).toBe('Nebula Cinema');
  });

  it('set + get roundtrip preserves shape', async () => {
    await repo.set(TEST_KEY, { foo: 'bar', n: 42, list: [1, 2, 3] }, { category: 'misc' });
    const v = await repo.get<{ foo: string; n: number; list: number[] }>(TEST_KEY);
    expect(v).toEqual({ foo: 'bar', n: 42, list: [1, 2, 3] });
  });

  it('set is idempotent (overwrites prior value)', async () => {
    await repo.set(TEST_KEY, 'first', { category: 'misc' });
    await repo.set(TEST_KEY, 'second', { category: 'misc' });
    expect(await repo.get(TEST_KEY)).toBe('second');
  });

  it('getMany returns map for present keys only', async () => {
    const out = await repo.getMany(['site.name', '__nonexistent__']);
    expect(out['site.name']).toBe('Nebula Cinema');
    expect(out['__nonexistent__']).toBeUndefined();
  });

  it('list filters by category', async () => {
    const siteSettings = await repo.list('site');
    expect(siteSettings.length).toBeGreaterThan(0);
    expect(siteSettings.every((s) => s.category === 'site')).toBe(true);
  });
});
