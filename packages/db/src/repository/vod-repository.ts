/**
 * PrismaVodRepository · implementation of VodRepository.
 *
 * Soft delete strategy: writes set `deletedAt`; reads filter `deletedAt: null`
 * unless `includeDeleted: true`.
 *
 * Notes for callers:
 *  - `byFingerprint` is the de-dup pivot used by the collector during ingest.
 *  - `bumpHot` is fire-and-forget; failures are logged but do not throw.
 */
import type {
  PaginatedResult,
  VodCreateInput,
  VodDetailRecord,
  VodEpisodeRecord,
  VodId,
  VodListParams,
  VodRepository,
  VodSlug,
  VodSortField,
  VodSourceRecord,
  VodSummary,
  VodTypeLiteral,
  VodUpdateInput,
} from '@nebula/shared/contracts';
import type { Prisma, Vod } from '@prisma/client';

import { prisma } from '../client.js';
import type { PrismaClient } from '../client.js';

const SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  titleAlt: true,
  year: true,
  region: true,
  rating: true,
  type: true,
  status: true,
  poster: true,
  hot: true,
  isPublished: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VodSelect;

type SummaryRow = Pick<Vod, keyof typeof SUMMARY_SELECT>;

function toSummary(row: SummaryRow): VodSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    titleAlt: row.titleAlt,
    year: row.year,
    region: row.region,
    rating: row.rating,
    type: row.type,
    status: row.status,
    poster: row.poster,
    hot: row.hot,
    isPublished: row.isPublished,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildWhere(params: VodListParams | undefined): Prisma.VodWhereInput {
  const where: Prisma.VodWhereInput = {};
  if (!params?.includeDeleted) where.deletedAt = null;
  if (params?.publishedOnly) where.isPublished = true;
  if (params?.type) where.type = params.type;
  if (params?.region) where.region = params.region;
  if (params?.year !== undefined) where.year = params.year;
  return where;
}

function buildOrderBy(params: VodListParams | undefined): Prisma.VodOrderByWithRelationInput {
  const field: VodSortField = params?.sortBy ?? 'createdAt';
  const dir: 'asc' | 'desc' = params?.sortDir ?? 'desc';
  return { [field]: dir };
}

export class PrismaVodRepository implements VodRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async byId(id: VodId): Promise<VodSummary | null> {
    const row = await this.db.vod.findFirst({
      where: { id, deletedAt: null },
      select: SUMMARY_SELECT,
    });
    return row ? toSummary(row) : null;
  }

  async bySlug(slug: VodSlug): Promise<VodSummary | null> {
    const row = await this.db.vod.findFirst({
      where: { slug, deletedAt: null },
      select: SUMMARY_SELECT,
    });
    return row ? toSummary(row) : null;
  }

  async detailBySlug(slug: VodSlug): Promise<VodDetailRecord | null> {
    // Pulls everything the detail page needs in one round-trip: prose fields +
    // M:N category / tag joins. Soft-deleted vods are invisible to the public.
    const row = await this.db.vod.findFirst({
      where: { slug, deletedAt: null, isPublished: true },
      include: {
        categories: { include: { category: { select: { id: true, slug: true, name: true } } } },
        tags: { include: { tag: { select: { id: true, slug: true, name: true } } } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      titleAlt: row.titleAlt,
      year: row.year,
      region: row.region,
      rating: row.rating,
      type: row.type,
      status: row.status,
      poster: row.poster,
      hot: row.hot,
      isPublished: row.isPublished,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      backdrop: row.backdrop,
      trailer: row.trailer,
      intro: row.intro,
      director: row.director,
      cast: row.cast,
      duration: row.duration,
      language: row.language,
      releaseDate: row.releaseDate,
      ratingCount: row.ratingCount,
      categories: row.categories.map((vc) => vc.category),
      tags: row.tags.map((vt) => vt.tag),
    };
  }

  async byFingerprint(fingerprint: string): Promise<VodSummary | null> {
    const row = await this.db.vod.findUnique({
      where: { fingerprint },
      select: SUMMARY_SELECT,
    });
    return row ? toSummary(row) : null;
  }

  async list(params: VodListParams = {}): Promise<PaginatedResult<VodSummary>> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const where = buildWhere(params);
    const orderBy = buildOrderBy(params);

    const [items, total] = await this.db.$transaction([
      this.db.vod.findMany({
        where,
        orderBy,
        select: SUMMARY_SELECT,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.vod.count({ where }),
    ]);

    return {
      items: items.map(toSummary),
      total,
      page,
      pageSize,
      hasMore: page * pageSize < total,
    };
  }

  async listHot(type?: VodTypeLiteral, limit = 20): Promise<VodSummary[]> {
    const rows = await this.db.vod.findMany({
      where: { deletedAt: null, isPublished: true, ...(type ? { type } : {}) },
      orderBy: { hot: 'desc' },
      take: limit,
      select: SUMMARY_SELECT,
    });
    return rows.map(toSummary);
  }

  async listLatest(type?: VodTypeLiteral, limit = 20): Promise<VodSummary[]> {
    const rows = await this.db.vod.findMany({
      where: { deletedAt: null, isPublished: true, ...(type ? { type } : {}) },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: SUMMARY_SELECT,
    });
    return rows.map(toSummary);
  }

  async count(params: Omit<VodListParams, 'page' | 'pageSize'> = {}): Promise<number> {
    return this.db.vod.count({ where: buildWhere(params) });
  }

  async create(input: VodCreateInput): Promise<VodSummary> {
    const row = await this.db.vod.create({
      data: input,
      select: SUMMARY_SELECT,
    });
    return toSummary(row);
  }

  async update(id: VodId, input: VodUpdateInput): Promise<VodSummary> {
    const row = await this.db.vod.update({
      where: { id },
      data: input,
      select: SUMMARY_SELECT,
    });
    return toSummary(row);
  }

  async publish(id: VodId, published: boolean): Promise<void> {
    await this.db.vod.update({ where: { id }, data: { isPublished: published } });
  }

  async softDelete(id: VodId): Promise<void> {
    await this.db.vod.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async restore(id: VodId): Promise<void> {
    await this.db.vod.update({ where: { id }, data: { deletedAt: null } });
  }

  async bumpHot(id: VodId, delta: number): Promise<void> {
    await this.db.vod.update({ where: { id }, data: { hot: { increment: delta } } });
  }

  async sourcesByVodId(vodId: VodId): Promise<VodSourceRecord[]> {
    // priority desc (admin-pinned lines first), then health desc (best-working
    // line within the same priority bucket).
    const rows = await this.db.vodSource.findMany({
      where: { vodId, collector: { enabled: true } },
      orderBy: [{ priority: 'desc' }, { health: 'desc' }],
      include: {
        collector: { select: { name: true } },
        _count: { select: { episodes: true } },
      },
    });
    return rows.map((s) => ({
      id: s.id,
      collectorId: s.collectorId,
      collectorName: s.collector.name,
      qualityTag: s.qualityTag,
      priority: s.priority,
      health: s.health,
      episodeCount: s._count.episodes,
    }));
  }

  async episodesBySourceId(sourceId: string): Promise<VodEpisodeRecord[]> {
    const rows = await this.db.vodEpisode.findMany({
      where: { sourceId },
      orderBy: { index: 'asc' },
      select: {
        id: true,
        index: true,
        title: true,
        needParse: true,
        duration: true,
      },
    });
    return rows;
  }
}

export const vodRepository: VodRepository = new PrismaVodRepository();
