/**
 * MovieCard — primary catalog tile.
 *
 * Spec: docs/01-frontend-design.md §五 影视卡 + §四.1 (hover effects).
 *
 * What this card does:
 *   - 2:3 portrait poster with next/image (avif/webp negotiated)
 *   - hover: lift 2px, glow border, dim content unless hovered (handled by
 *     Tailwind group-hover) — no video preview yet (depends on P7 player)
 *   - meta row: rating + year + region as a single HUD line
 *
 * Server component on purpose — it has no client state, and keeping it RSC
 * lets MovieRail (which is 'use client') still receive a static markup tree.
 */
import Image from 'next/image';
import Link from 'next/link';

import { cn, RatingStar } from '@nebula/ui';

export interface MovieCardData {
  slug: string;
  title: string;
  titleAlt: string | null;
  poster: string | null;
  year: number | null;
  region: string | null;
  rating: number | null;
}

export interface MovieCardProps {
  data: MovieCardData;
  /**
   * Optional rank number overlay (used by Top10Rail).
   * Renders a giant Orbitron numeral behind the poster.
   */
  rank?: number;
  className?: string;
  /** Constrains poster width — overridden by parent container by default. */
  width?: number;
}

export function MovieCard({ data, rank, className, width = 200 }: MovieCardProps) {
  const meta = [data.year, data.region].filter((v): v is string | number => v != null).join(' · ');

  return (
    <Link
      href={`/vod/${data.slug}`}
      className={cn('group relative block w-full', className)}
      aria-label={`${data.title}${data.year ? ` (${data.year})` : ''}`}
    >
      {/* Optional rank overlay — sits behind the poster */}
      {rank !== undefined && (
        <span
          aria-hidden="true"
          className="font-display text-aurora/15 absolute -left-3 -top-2 z-0 select-none text-7xl font-black leading-none sm:-left-4 sm:text-8xl"
          style={{ WebkitTextStroke: '1px rgba(167,139,250,0.4)' }}
        >
          {rank}
        </span>
      )}

      <div
        className={cn(
          'rounded-glass z-1 border-border bg-bg-deep/60 relative overflow-hidden border',
          'ease-nebula transition-all duration-200',
          'group-hover:border-aurora group-hover:-translate-y-0.5 group-hover:shadow-[0_8px_28px_-8px_rgba(167,139,250,0.45)]',
        )}
      >
        <div className="aspect-[2/3] w-full">
          {data.poster ? (
            <Image
              src={data.poster}
              alt={data.title}
              width={width}
              height={width * 1.5}
              sizes="(max-width: 768px) 40vw, (max-width: 1280px) 22vw, 200px"
              className="ease-nebula h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              unoptimized={data.poster.includes('hongniuzyimage.com')}
            />
          ) : (
            <div className="bg-grad-nebula flex h-full w-full items-center justify-center">
              <span className="font-display text-text-dim text-2xl">N/A</span>
            </div>
          )}
        </div>

        {/* Bottom gradient + meta */}
        <div className="from-bg-void/95 via-bg-void/40 absolute inset-x-0 bottom-0 bg-gradient-to-t to-transparent px-3 pb-3 pt-10">
          <h3 className="font-heading text-text-primary line-clamp-1 text-sm font-semibold">
            {data.title}
          </h3>
          <div className="mt-1 flex items-center gap-2">
            <RatingStar value={data.rating} compact />
            {meta && <span className="font-hud text-text-dim text-[10px]">{meta}</span>}
          </div>
        </div>
      </div>
    </Link>
  );
}
