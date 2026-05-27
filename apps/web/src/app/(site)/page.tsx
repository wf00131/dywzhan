/**
 * Home page · RSC.
 *
 * Spec: docs/03-spec.md §3.2 (route table) + §3.3 (RSC owns SEO-critical
 * reads). docs/01-frontend-design.md §四.1 (Hero + horizontal rails).
 *
 * Why RSC + direct repository (no BFF round-trip):
 *   - The home page is the LCP-critical surface; saving one network hop
 *     keeps us comfortably under spec §3.5's 2.0s LCP budget.
 *   - Auth/RBAC don't apply (everything is public, publishedOnly=true).
 *   - We don't need React Query cache here — re-renders bypass server.
 *
 * ISR: `revalidate = 600` matches spec §3.2 "静态 + revalidate 600s".
 *
 * Data shape (5 sections):
 *   1. Hero: top 5 by hot, backdrop-preferred
 *   2. Rail "热映新片":  listLatest()       — newest 12
 *   3. Rail "热度榜":    listHot()  + rank  — top 10
 *   4. Rail "高分推荐":  list(sort=rating)  — 12 rows
 *   5. Rail "动漫专区":  listLatest(ANIME)  — 12 rows
 *
 * If the DB returns < 1 vod (cold start) we render an empty hero + skeletons.
 */
import { vodRepository } from '@nebula/db';
import { GlassCard } from '@nebula/ui';

import { HeroCarousel, type HeroSlide } from '@/components/HeroCarousel';
import { MovieCard } from '@/components/MovieCard';
import { MovieRail, MovieRailItem } from '@/components/MovieRail';

export const revalidate = 600;

export default async function HomePage() {
  // Fetch all rails in parallel — they're independent reads.
  const [heroPool, latest, hot, topRated, anime] = await Promise.all([
    vodRepository.listHot(undefined, 12),
    vodRepository.listLatest(undefined, 12),
    vodRepository.listHot(undefined, 10),
    vodRepository.list({
      page: 1,
      pageSize: 12,
      publishedOnly: true,
      sortBy: 'rating',
      sortDir: 'desc',
    }),
    vodRepository.listLatest('ANIME', 12),
  ]);

  // Hero: pick rows that actually have a poster. Fetch detail (for intro)
  // serially — capped at 5 round-trips so this stays well under the LCP budget.
  const heroSlides: HeroSlide[] = [];
  for (const v of heroPool) {
    if (!v.poster) continue;
    if (heroSlides.length >= 5) break;
    const detail = await vodRepository.detailBySlug(v.slug);
    if (!detail) continue;
    heroSlides.push({
      slug: detail.slug,
      title: detail.title,
      titleAlt: detail.titleAlt,
      intro: detail.intro,
      backdrop: detail.backdrop,
      poster: detail.poster,
      year: detail.year,
      region: detail.region,
      rating: detail.rating,
    });
  }

  return (
    <>
      {/* Bleed past the (site) layout's pt-24 to claim the full viewport */}
      <div className="-mt-24">
        {heroSlides.length > 0 ? <HeroCarousel slides={heroSlides} /> : <EmptyHero />}
      </div>

      <div className="mx-auto mt-12 max-w-6xl space-y-16 px-6 pb-20 sm:px-10 lg:px-20">
        {latest.length > 0 && (
          <MovieRail eyebrow="▸ LATEST · 热映新片" title="热映新片" more={{ href: '/list/movie' }}>
            {latest.map((v) => (
              <MovieRailItem key={v.id}>
                <MovieCard data={toCardData(v)} />
              </MovieRailItem>
            ))}
          </MovieRail>
        )}

        {hot.length > 0 && (
          <MovieRail eyebrow="▸ TRENDING · 热度榜" title="热度榜 TOP 10">
            {hot.map((v, i) => (
              <MovieRailItem
                key={v.id}
                className="w-[50vw] shrink-0 snap-start sm:w-48 md:w-52 lg:w-56"
              >
                <MovieCard data={toCardData(v)} rank={i + 1} />
              </MovieRailItem>
            ))}
          </MovieRail>
        )}

        {topRated.items.length > 0 && (
          <MovieRail
            eyebrow="▸ ACCLAIMED · 高分推荐"
            title="高分推荐"
            more={{ href: '/list/movie?sort=rating' }}
          >
            {topRated.items.map((v) => (
              <MovieRailItem key={v.id}>
                <MovieCard data={toCardData(v)} />
              </MovieRailItem>
            ))}
          </MovieRail>
        )}

        {anime.length > 0 && (
          <MovieRail
            eyebrow="▸ ANIMATION · 动漫专区"
            title="动漫专区"
            more={{ href: '/list/anime' }}
          >
            {anime.map((v) => (
              <MovieRailItem key={v.id}>
                <MovieCard data={toCardData(v)} />
              </MovieRailItem>
            ))}
          </MovieRail>
        )}

        {latest.length === 0 && (
          <GlassCard className="text-center">
            <p className="font-hud text-text-muted text-xs uppercase tracking-widest">
              ▸ NO DATA · 暂无可显示内容
            </p>
            <p className="font-body text-text-dim mt-3 text-sm">采集任务尚未跑完，稍后回来。</p>
          </GlassCard>
        )}
      </div>
    </>
  );
}

function toCardData(v: {
  slug: string;
  title: string;
  titleAlt: string | null;
  poster: string | null;
  year: number | null;
  region: string | null;
  rating: number | null;
}) {
  return {
    slug: v.slug,
    title: v.title,
    titleAlt: v.titleAlt,
    poster: v.poster,
    year: v.year,
    region: v.region,
    rating: v.rating,
  };
}

function EmptyHero() {
  return (
    <section className="bg-grad-nebula relative flex h-[60vh] min-h-[400px] items-center justify-center overflow-hidden">
      <div className="space-y-3 text-center">
        <p className="font-hud text-aurora text-xs uppercase tracking-[0.4em]">▸ NEBULA CINEMA</p>
        <h1 className="font-display text-text-primary text-5xl font-black sm:text-7xl">
          空间已就绪
        </h1>
        <p className="font-body text-text-muted text-sm">数据正在路上⋯</p>
      </div>
    </section>
  );
}
