/**
 * PrismaCollectorRepository · implementation of CollectorRepository.
 */
import type {
  CollectorCreateInput,
  CollectorId,
  CollectorListParams,
  CollectorRecord,
  CollectorRepository,
  CollectorUpdateInput,
  PaginatedResult,
} from '@nebula/shared/contracts';
import type { Collector, Prisma } from '@prisma/client';

import { prisma } from '../client.js';
import type { PrismaClient } from '../client.js';

function toRecord(row: Collector): CollectorRecord {
  return {
    id: row.id,
    name: row.name,
    apiUrl: row.apiUrl,
    protocol: row.protocol,
    weight: row.weight,
    enabled: row.enabled,
    schedule: row.schedule,
    proxyMode: row.proxyMode,
    referer: row.referer,
    userAgent: row.userAgent,
    rateLimit: row.rateLimit,
    timeoutMs: row.timeoutMs,
    successRate: row.successRate,
    totalCount: row.totalCount,
    lastRunAt: row.lastRunAt,
    lastError: row.lastError,
    cooledUntil: row.cooledUntil,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaCollectorRepository implements CollectorRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async byId(id: CollectorId): Promise<CollectorRecord | null> {
    const row = await this.db.collector.findUnique({ where: { id } });
    return row ? toRecord(row) : null;
  }

  async list(params: CollectorListParams = {}): Promise<PaginatedResult<CollectorRecord>> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 50;
    const where: Prisma.CollectorWhereInput = {};
    if (params.enabled !== undefined) where.enabled = params.enabled;
    if (params.cooled !== undefined) {
      where.cooledUntil = params.cooled ? { gt: new Date() } : null;
    }

    const [items, total] = await this.db.$transaction([
      this.db.collector.findMany({
        where,
        orderBy: [{ enabled: 'desc' }, { weight: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.collector.count({ where }),
    ]);

    return {
      items: items.map(toRecord),
      total,
      page,
      pageSize,
      hasMore: page * pageSize < total,
    };
  }

  async listEligible(): Promise<CollectorRecord[]> {
    const now = new Date();
    const rows = await this.db.collector.findMany({
      where: {
        enabled: true,
        OR: [{ cooledUntil: null }, { cooledUntil: { lte: now } }],
      },
      orderBy: { weight: 'desc' },
    });
    return rows.map(toRecord);
  }

  async create(input: CollectorCreateInput): Promise<CollectorRecord> {
    const row = await this.db.collector.create({ data: input });
    return toRecord(row);
  }

  async update(id: CollectorId, input: CollectorUpdateInput): Promise<CollectorRecord> {
    const row = await this.db.collector.update({ where: { id }, data: input });
    return toRecord(row);
  }

  async enable(id: CollectorId): Promise<void> {
    await this.db.collector.update({ where: { id }, data: { enabled: true } });
  }

  async disable(id: CollectorId): Promise<void> {
    await this.db.collector.update({ where: { id }, data: { enabled: false } });
  }

  async recordRun(
    id: CollectorId,
    result: { success: boolean; error?: string | null; insertedDelta?: number },
  ): Promise<void> {
    const data: Prisma.CollectorUpdateInput = {
      lastRunAt: new Date(),
      lastError: result.error ?? null,
    };
    if (result.insertedDelta) {
      data.totalCount = { increment: result.insertedDelta };
    }
    // Sliding window approximation: weight current run 5%, history 95%.
    const previous = await this.db.collector.findUnique({
      where: { id },
      select: { successRate: true },
    });
    const prev = previous?.successRate ?? 1;
    const current = result.success ? 1 : 0;
    data.successRate = prev * 0.95 + current * 0.05;
    await this.db.collector.update({ where: { id }, data });
  }

  async cool(id: CollectorId, until: Date): Promise<void> {
    await this.db.collector.update({ where: { id }, data: { cooledUntil: until } });
  }

  async uncool(id: CollectorId): Promise<void> {
    await this.db.collector.update({ where: { id }, data: { cooledUntil: null } });
  }
}

export const collectorRepository: CollectorRepository = new PrismaCollectorRepository();
