/**
 * GET /api/v1/vod/[slug]
 *
 * Spec: docs/03-spec.md §3.2 / §9.1.
 *
 * Returns full VodDetail for the public detail page. 404 when slug is unknown,
 * soft-deleted, or unpublished. JSON-LD generation lives at the page layer
 * (it consumes this same response).
 *
 * `bumpHot(+1)` runs fire-and-forget — view counts are eventually-consistent;
 * losing the +1 due to a DB hiccup is preferable to blocking the response.
 */
import { vodRepository } from '@nebula/db';
import { vodDetailSchema } from '@nebula/shared/contracts';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  { params }: { params: { slug: string } },
): Promise<NextResponse> {
  const detail = await vodRepository.detailBySlug(params.slug);
  if (!detail) {
    return NextResponse.json({ error: { code: 'VOD.NOT_FOUND' } }, { status: 404 });
  }

  // Best-effort hot bump; never block the response on it.
  vodRepository.bumpHot(detail.id, 1).catch((err) => {
    // eslint-disable-next-line no-console
    console.warn('[vod.detail] bumpHot failed', err);
  });

  return NextResponse.json(
    vodDetailSchema.parse({
      id: detail.id,
      slug: detail.slug,
      title: detail.title,
      titleAlt: detail.titleAlt,
      year: detail.year,
      region: detail.region,
      rating: detail.rating,
      type: detail.type,
      status: detail.status,
      poster: detail.poster,
      hot: detail.hot,
      backdrop: detail.backdrop,
      trailer: detail.trailer,
      intro: detail.intro,
      director: detail.director,
      cast: detail.cast,
      duration: detail.duration,
      language: detail.language,
      releaseDate: detail.releaseDate,
      ratingCount: detail.ratingCount,
      categories: detail.categories,
      tags: detail.tags,
    }),
  );
}
