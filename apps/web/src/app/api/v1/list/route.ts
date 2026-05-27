/**
 * GET /api/v1/list
 *
 * Spec: docs/03-spec.md §3.2 / §9.1.
 *
 * Public list endpoint backing /list/[type] and the home page rails.
 * Filters: type / region / year / sort / page. PaginatedResult shape.
 *
 * Why dynamic + force-no-store: list rows are short-lived (採集 cron 每小时
 * 跑一次) and the BFF is on Vercel; route-segment static caching would be
 * stale within the 1h horizon. Use Next's `revalidate` at the page layer
 * for ISR (spec §3.2 says home/list ISR 600s).
 */
import { vodRepository } from '@nebula/db';
import {
  listVodRequestSchema,
  listVodResponseSchema,
  type VodCard,
} from '@nebula/shared/contracts';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const params = listVodRequestSchema.safeParse({
    type: url.searchParams.get('type') ?? undefined,
    region: url.searchParams.get('region') ?? undefined,
    year: url.searchParams.get('year') ?? undefined,
    sort: url.searchParams.get('sort') ?? undefined,
    page: url.searchParams.get('page') ?? undefined,
    pageSize: url.searchParams.get('pageSize') ?? undefined,
  });
  if (!params.success) {
    return NextResponse.json(
      { error: { code: 'SYSTEM.VALIDATION_FAILED', detail: params.error.flatten() } },
      { status: 400 },
    );
  }

  const { page, pageSize, type, region, year, sort } = params.data;

  // Map list-API sort string to Repository sort field. The contract enum is
  // a superset of VodSortField, so the cast is exact.
  const result = await vodRepository.list({
    page,
    pageSize,
    publishedOnly: true,
    sortBy: sort,
    sortDir: 'desc',
    ...(type && { type }),
    ...(region && { region }),
    ...(year !== undefined && { year }),
  });

  const items: VodCard[] = result.items.map((v) => ({
    id: v.id,
    slug: v.slug,
    title: v.title,
    titleAlt: v.titleAlt,
    year: v.year,
    region: v.region,
    rating: v.rating,
    type: v.type,
    status: v.status,
    poster: v.poster,
    hot: v.hot,
  }));

  return NextResponse.json(
    listVodResponseSchema.parse({
      items,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.hasMore,
    }),
  );
}
