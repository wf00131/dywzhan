/**
 * GET /api/v1/vod/[slug]/episodes?src=<sourceId>
 *
 * Spec: docs/03-spec.md §3.2 / §9.1; docs/01-frontend-design.md §四.2
 * (<EpisodeGrid> 三态：已看/当前/未看 — watch state lives in /me, this
 * endpoint is the static episode catalog only).
 *
 * Validates that the `src` belongs to this slug — prevents a probing client
 * from listing episodes of a hidden vod by guessing a sourceId.
 */
import { vodRepository } from '@nebula/db';
import { vodEpisodeSchema } from '@nebula/shared/contracts';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const responseSchema = z.object({ episodes: z.array(vodEpisodeSchema) });

export async function GET(
  req: Request,
  { params }: { params: { slug: string } },
): Promise<NextResponse> {
  const url = new URL(req.url);
  const src = url.searchParams.get('src');
  if (!src) {
    return NextResponse.json(
      { error: { code: 'SYSTEM.VALIDATION_FAILED', message: 'missing `src` query param' } },
      { status: 400 },
    );
  }

  const summary = await vodRepository.bySlug(params.slug);
  if (!summary || !summary.isPublished) {
    return NextResponse.json({ error: { code: 'VOD.NOT_FOUND' } }, { status: 404 });
  }

  // Confirm `src` belongs to this vod; otherwise surface 404 same as bad slug.
  const sources = await vodRepository.sourcesByVodId(summary.id);
  if (!sources.some((s) => s.id === src)) {
    return NextResponse.json({ error: { code: 'SOURCE.NOT_FOUND' } }, { status: 404 });
  }

  const episodes = await vodRepository.episodesBySourceId(src);
  return NextResponse.json(
    responseSchema.parse({
      episodes: episodes.map((e) => ({
        id: e.id,
        index: e.index,
        title: e.title,
        needParse: e.needParse,
        duration: e.duration,
      })),
    }),
  );
}
