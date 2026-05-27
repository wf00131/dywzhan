/**
 * PrismaPlanRepository · implementation of PlanRepository.
 *
 * Decimal handling: Prisma returns `Decimal` instances. We serialize to string
 * to keep precision when crossing process boundaries (RSC -> client component,
 * worker -> BFF). Prices have at most two decimals, so this is lossless.
 */
import type {
  PlanCode,
  PlanFeatures,
  PlanId,
  PlanRecord,
  PlanRepository,
} from '@nebula/shared/contracts';
import type { Plan, Prisma } from '@prisma/client';

import { prisma } from '../client.js';
import type { PrismaClient } from '../client.js';

function toRecord(row: Plan): PlanRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    priceUSD: row.priceUSD.toString(),
    priceCNY: row.priceCNY ? row.priceCNY.toString() : null,
    durationDays: row.durationDays,
    features: row.features as unknown as PlanFeatures,
    enabled: row.enabled,
    isDefault: row.isDefault,
    order: row.order,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaPlanRepository implements PlanRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async byId(id: PlanId): Promise<PlanRecord | null> {
    const row = await this.db.plan.findUnique({ where: { id } });
    return row ? toRecord(row) : null;
  }

  async byCode(code: PlanCode): Promise<PlanRecord | null> {
    const row = await this.db.plan.findUnique({ where: { code } });
    return row ? toRecord(row) : null;
  }

  async defaultPlan(): Promise<PlanRecord | null> {
    const row = await this.db.plan.findFirst({ where: { isDefault: true, enabled: true } });
    return row ? toRecord(row) : null;
  }

  async listEnabled(): Promise<PlanRecord[]> {
    const rows = await this.db.plan.findMany({
      where: { enabled: true },
      orderBy: { order: 'asc' },
    });
    return rows.map(toRecord);
  }

  async upsertByCode(
    code: PlanCode,
    input: Omit<PlanRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<PlanRecord> {
    const data: Prisma.PlanCreateInput = {
      code: input.code,
      name: input.name,
      description: input.description,
      priceUSD: input.priceUSD,
      priceCNY: input.priceCNY,
      durationDays: input.durationDays,
      features: input.features as unknown as Prisma.InputJsonValue,
      enabled: input.enabled,
      isDefault: input.isDefault,
      order: input.order,
    };
    const row = await this.db.plan.upsert({
      where: { code },
      update: data,
      create: data,
    });
    return toRecord(row);
  }
}

export const planRepository: PlanRepository = new PrismaPlanRepository();
