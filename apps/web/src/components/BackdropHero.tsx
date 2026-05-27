/**
 * BackdropHero — full-bleed cinematic header for /vod/[slug].
 *
 * Spec: docs/01-frontend-design.md §四.2 (Backdrop 模糊渐隐 60vh + 海报 +
 * Orbitron 大字片名 + 极光渐变描边).
 *
 * Pure server component — no hover preview yet (P7 player handles trailers).
 */
import Image from 'next/image';

import { GlowButton, RatingStar, cn } from '@nebula/ui';
import { Bookmark, Play, Share2 } from 'lucide-react';
import Link from 'next/link';

import type { VodDetail } from '@nebula/shared/contracts';

export interface BackdropHeroProps {
  vod: VodDetail;
  /** Optional first-source first-episode link for the primary CTA. */
  playHref?: string;
}

export function BackdropHero({ vod, playHref }: BackdropHeroProps) {
  const meta = [vod.year, vod.region, vod.language, vod.duration ? `${vod.duration} 分钟` : null]
    .filter((v): v is string | number => v != null)
    .map(String);

  return (
    <section className="relative">
      {/* Backdrop layer */}
      <div className="relative h-[60vh] min-h-[420px] w-full overflow-hidden">
        {vod.backdrop || vod.poster ? (
          <Image
            src={vod.backdrop ?? vod.poster ?? ''}
            alt=""
            fill
            priority
            sizes="100vw"
            className="scale-105 object-cover object-top blur-sm"
            unoptimized={(vod.backdrop ?? vod.poster ?? '').includes('hongniuzyimage.com')}
          />
        ) : (
          <div className="bg-grad-nebula absolute inset-0" />
        )}
        {/* Gradient that fades to bg-void at the bottom */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,9,27,0.4) 0%, rgba(7,9,27,0.7) 50%, rgba(0,0,0,1) 100%)',
          }}
        />
      </div>

      {/* Foreground: poster + meta, pulled up over the backdrop fade */}
      <div className="relative z-10 -mt-56 px-6 pb-10 sm:px-10 lg:px-20">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-end">
          {/* Poster card with aurora rim */}
          <div className="shrink-0">
            <div
              className={cn(
                'rounded-glass border-border bg-bg-deep/60 relative aspect-[2/3] w-44 overflow-hidden border sm:w-52',
                'shadow-[0_24px_64px_-16px_rgba(167,139,250,0.45)]',
              )}
              style={{
                backgroundImage:
                  'linear-gradient(135deg, rgba(167,139,250,0.25), rgba(34,211,238,0.18)) border-box',
              }}
            >
              {vod.poster ? (
                <Image
                  src={vod.poster}
                  alt={vod.title}
                  width={208}
                  height={312}
                  sizes="(max-width: 768px) 176px, 208px"
                  className="h-full w-full object-cover"
                  unoptimized={vod.poster.includes('hongniuzyimage.com')}
                />
              ) : (
                <div className="bg-grad-nebula flex h-full w-full items-center justify-center">
                  <span className="font-display text-text-dim text-2xl">N/A</span>
                </div>
              )}
            </div>
          </div>

          {/* Title + meta + CTA */}
          <div className="flex-1 space-y-4">
            <p className="font-hud text-aurora text-[10px] uppercase tracking-[0.4em]">
              ▸ {vod.type} · {vod.status}
            </p>
            <h1 className="font-display text-text-primary text-4xl font-black leading-tight sm:text-5xl lg:text-6xl">
              {vod.title}
            </h1>
            {vod.titleAlt && (
              <p className="font-heading text-text-muted text-base sm:text-lg">{vod.titleAlt}</p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <RatingStar value={vod.rating} />
              {meta.map((m) => (
                <span key={m} className="font-hud text-text-muted text-xs">
                  {m}
                </span>
              ))}
            </div>

            {vod.tags.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {vod.tags.map((t) => (
                  <li
                    key={t.id}
                    className="border-border bg-surface-glass text-text-muted backdrop-blur-glass rounded-full border px-3 py-1 text-xs"
                  >
                    {t.name}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {playHref ? (
                <Link href={playHref} aria-label={`播放《${vod.title}》`}>
                  <GlowButton size="lg" icon={<Play className="h-4 w-4 fill-current" />}>
                    立即观看
                  </GlowButton>
                </Link>
              ) : (
                <GlowButton size="lg" disabled icon={<Play className="h-4 w-4 fill-current" />}>
                  暂无可播线路
                </GlowButton>
              )}
              <GlowButton size="lg" variant="glass" icon={<Bookmark className="h-4 w-4" />}>
                收藏
              </GlowButton>
              <GlowButton size="lg" variant="glass" icon={<Share2 className="h-4 w-4" />}>
                分享
              </GlowButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
