/**
 * /vod/[slug] — single-vod detail page (RSC + ISR + JSON-LD).
 *
 * Spec: docs/03-spec.md §3.2 (route table) + §3.4 (interactions);
 *       docs/01-frontend-design.md §四.2 (BackdropHero / SourceTabs / EpisodeGrid).
 *
 * JSON-LD: `Vod.type` MOVIE → schema.org/Movie, others → schema.org/TVSeries
 * per spec §3.2 wording. Other fields (rating, datePublished, director, etc.)
 * are filled when present, otherwise omitted from the JSON-LD output to
 * avoid schema-validation warnings in Google Rich Results.
 *
 * Cache: revalidate=3600 matches spec §3.2 ("ISR 3600s"). The hot bump in
 * /api/v1/vod/[slug] is the source of truth for view counts, so this page
 * intentionally does NOT call bumpHot — RSC re-runs on revalidate would
 * inflate counts.
 */
import { vodRepository } from '@nebula/db';
import type { VodDetail, VodTypeLiteral } from '@nebula/shared/contracts';
import { GlassCard } from '@nebula/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { BackdropHero } from '@/components/BackdropHero';
import { SourceTabs, type SourceTabsEpisode, type SourceTabsSource } from '@/components/SourceTabs';

export const revalidate = 3600;

interface PageProps {
  params: { slug: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const detail = await vodRepository.detailBySlug(params.slug);
  if (!detail) {
    return { title: '影视未找到', robots: { index: false } };
  }
  const desc =
    detail.intro?.slice(0, 160) ?? `${detail.title}${detail.year ? ` · ${detail.year}` : ''}`;
  return {
    title: detail.title + (detail.year ? ` (${detail.year})` : ''),
    description: desc,
    openGraph: {
      title: detail.title,
      description: desc,
      ...(detail.poster && { images: [detail.poster] }),
      type: detail.type === 'MOVIE' ? 'video.movie' : 'video.tv_show',
    },
    alternates: {
      canonical: `/vod/${detail.slug}`,
    },
  };
}

export default async function VodDetailPage({ params }: PageProps) {
  const detail = await vodRepository.detailBySlug(params.slug);
  if (!detail) notFound();

  const sourceRecords = await vodRepository.sourcesByVodId(detail.id);

  // Pre-fetch all episode catalogs in parallel — pages average 5 sources × 20
  // episodes; this keeps the initial render fast and avoids a client waterfall.
  const episodesBySource: Record<string, SourceTabsEpisode[]> = {};
  await Promise.all(
    sourceRecords.map(async (s) => {
      const eps = await vodRepository.episodesBySourceId(s.id);
      episodesBySource[s.id] = eps.map((e) => ({
        id: e.id,
        index: e.index,
        title: e.title,
        needParse: e.needParse,
      }));
    }),
  );

  const sources: SourceTabsSource[] = sourceRecords.map((s) => ({
    id: s.id,
    collectorName: s.collectorName,
    qualityTag: s.qualityTag,
    health: s.health,
    episodeCount: s.episodeCount,
  }));

  const detailContract: VodDetail = {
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
  };

  return (
    <>
      {/* JSON-LD: Movie or TVSeries depending on type */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildJsonLd(detailContract)) }}
      />

      {/* Bleed past pt-24 so the backdrop hugs the top of the viewport */}
      <div className="-mt-24">
        <BackdropHero vod={detailContract} />
      </div>

      <div className="mx-auto max-w-6xl space-y-12 px-6 pb-20 sm:px-10 lg:px-20">
        {detailContract.intro && (
          <GlassCard variant="default">
            <h2 className="font-display text-text-primary mb-3 text-xl font-bold">剧情简介</h2>
            <p className="font-body text-text-muted whitespace-pre-line text-sm leading-relaxed">
              {detailContract.intro}
            </p>
            {(detailContract.director || detailContract.cast) && (
              <dl className="mt-6 space-y-2 text-sm">
                {detailContract.director && <Row label="导演" value={detailContract.director} />}
                {detailContract.cast && <Row label="主演" value={detailContract.cast} />}
              </dl>
            )}
          </GlassCard>
        )}

        <section className="space-y-4">
          <h2 className="font-display text-text-primary text-2xl font-bold sm:text-3xl">
            选源 / 选集
          </h2>
          <SourceTabs sources={sources} episodesBySource={episodesBySource} />
        </section>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="font-hud text-text-dim w-12 shrink-0 text-xs uppercase tracking-widest">
        {label}
      </dt>
      <dd className="font-body text-text-muted">{value}</dd>
    </div>
  );
}

function buildJsonLd(detail: VodDetail): Record<string, unknown> {
  const base: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': pickSchemaType(detail.type),
    name: detail.title,
    ...(detail.titleAlt && { alternateName: detail.titleAlt }),
    ...(detail.intro && { description: detail.intro.slice(0, 5000) }),
    ...(detail.poster && { image: detail.poster }),
    ...(detail.releaseDate && { datePublished: detail.releaseDate.toISOString().slice(0, 10) }),
    ...(detail.year && !detail.releaseDate && { datePublished: String(detail.year) }),
  };

  if (detail.director) {
    base.director = detail.director.split(/[、,，]/).map((name) => ({
      '@type': 'Person',
      name: name.trim(),
    }));
  }
  if (detail.cast) {
    base.actor = detail.cast.split(/[、,，]/).map((name) => ({
      '@type': 'Person',
      name: name.trim(),
    }));
  }
  if (detail.rating !== null && detail.ratingCount > 0) {
    base.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: detail.rating,
      bestRating: 10,
      worstRating: 0,
      ratingCount: detail.ratingCount,
    };
  }
  if (detail.duration) {
    base.duration = `PT${detail.duration}M`;
  }
  if (detail.region) base.contentLocation = { '@type': 'Place', name: detail.region };
  if (detail.tags.length > 0) base.genre = detail.tags.map((t) => t.name);

  return base;
}

function pickSchemaType(type: VodTypeLiteral): string {
  if (type === 'MOVIE') return 'Movie';
  // SERIES / ANIME / VARIETY / DOC / SHORT all map to TVSeries — schema.org
  // doesn't have a 1:1 short / variety entry; TVSeries is the umbrella per
  // Google's structured-data guidelines.
  return 'TVSeries';
}
