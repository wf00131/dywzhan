/**
 * PrismaSettingRepository · implementation of SettingRepository.
 *
 * Cache invalidation: mutations are expected to publish a Redis "setting:reload"
 * event. The publish call lives in the BFF layer (not in this Repository) to
 * keep the data layer free of transport concerns.
 */
import type {
  SettingCategory,
  SettingKey,
  SettingRecord,
  SettingRepository,
} from '@nebula/shared/contracts';
import type { Prisma, Setting } from '@prisma/client';

import { prisma } from '../client.js';
import type { PrismaClient } from '../client.js';

function toRecord(row: Setting): SettingRecord {
  return {
    key: row.key,
    value: row.value as unknown,
    category: row.category,
    description: row.description,
    updatedAt: row.updatedAt,
  };
}

export class PrismaSettingRepository implements SettingRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async get<T = unknown>(key: SettingKey): Promise<T | null> {
    const row = await this.db.setting.findUnique({ where: { key } });
    return row ? (row.value as unknown as T) : null;
  }

  async getMany<T = unknown>(keys: SettingKey[]): Promise<Record<string, T>> {
    if (keys.length === 0) return {};
    const rows = await this.db.setting.findMany({ where: { key: { in: keys } } });
    const out: Record<string, T> = {};
    for (const row of rows) {
      out[row.key] = row.value as unknown as T;
    }
    return out;
  }

  async list(category?: SettingCategory): Promise<SettingRecord[]> {
    const args: Prisma.SettingFindManyArgs = {
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    };
    if (category) args.where = { category };
    const rows = await this.db.setting.findMany(args);
    return rows.map(toRecord);
  }

  async set(
    key: SettingKey,
    value: unknown,
    opts: { category?: SettingCategory; description?: string } = {},
  ): Promise<void> {
    const data: Prisma.SettingUpsertArgs['create'] = {
      key,
      value: value as Prisma.InputJsonValue,
      category: opts.category ?? 'misc',
      description: opts.description ?? null,
    };
    const update: Prisma.SettingUpsertArgs['update'] = {
      value: value as Prisma.InputJsonValue,
    };
    if (opts.category !== undefined) update.category = opts.category;
    if (opts.description !== undefined) update.description = opts.description;
    await this.db.setting.upsert({
      where: { key },
      create: data,
      update,
    });
  }

  async delete(key: SettingKey): Promise<void> {
    await this.db.setting.delete({ where: { key } });
  }
}

export const settingRepository: SettingRepository = new PrismaSettingRepository();
