/**
 * GET /api/v1/vod/[slug]/sources
 *
 * Spec: docs/03-spec.md §3.2 / §9.1; docs/01-frontend-design.md §四.2
 * (<SourceTabs> 多线路切换 + 健康度指示灯).
 *
 * Returns active (`enabled` collector) source lines, ordered by priority desc
 * then health desc. Empty array when the vod exists but has no live sources
 * (e.g. all underlying collectors disabled) — caller renders "暂无可播线路".
 *
 * 404 when the slug doesn't exist OR is unpublished, matching /vod/[slug] —
 * we don't want a leaked detail page to hide while sources still respond.
 */
import { vodRepository } from '@nebula/db';
import { vodSourceSchema } from '@nebula/shared/contracts';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const responseSchema = z.object({ sources: z.array(vodSourceSchema) });

export async function GET(
  _req: Request,
  { params }: { params: { slug: string } },
): Promise<NextResponse> {
  const summary = await vodRepository.bySlug(params.slug);
  if (!summary || !summary.isPublished) {
    return NextResponse.json({ error: { code: 'VOD.NOT_FOUND' } }, { status: 404 });
  }

  const sources = await vodRepository.sourcesByVodId(summary.id);
  return NextResponse.json(
    responseSchema.parse({
      sources: sources.map((s) => ({
        id: s.id,
        collectorId: s.collectorId,
        collectorName: s.collectorName,
        qualityTag: s.qualityTag,
        priority: s.priority,
        health: s.health,
        episodeCount: s.episodeCount,
      })),
    }),
  );
}
