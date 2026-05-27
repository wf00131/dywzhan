'use client';

/**
 * MovieRail — horizontal scroll rail for the home page.
 *
 * Spec: docs/01-frontend-design.md §四.1 (横向滚动轨道：scroll-snap-x mandatory,
 * 端点羽化遮罩, 左右悬浮箭头).
 *
 * Behaviour:
 *   - One-page scroll on arrow click (~80% of container width).
 *   - Arrows fade in on container hover; mobile (touch) keeps swipe + dots.
 *   - `scroll-snap-mandatory` on the inner track so cards land aligned.
 *   - Edge fade gradient (left/right) hints at more content.
 *
 * Why client component: scroll-state arrows + raf-throttled scroll listener
 * for fade visibility. Children stay RSC-friendly (MovieCard is RSC).
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '@nebula/ui';

export interface MovieRailProps {
  title: string;
  /** Optional accent shown above the title — e.g. "▸ TRENDING" HUD line. */
  eyebrow?: string;
  /** Optional CTA at the right end of the title row. */
  more?: { href: string; label?: string };
  children: ReactNode;
  className?: string;
}

export function MovieRail({ title, eyebrow, more, children, className }: MovieRailProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  const updateArrows = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const { scrollLeft, scrollWidth, clientWidth } = track;
    setCanLeft(scrollLeft > 8);
    setCanRight(scrollLeft + clientWidth < scrollWidth - 8);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    updateArrows();
    track.addEventListener('scroll', updateArrows, { passive: true });
    window.addEventListener('resize', updateArrows);
    return () => {
      track.removeEventListener('scroll', updateArrows);
      window.removeEventListener('resize', updateArrows);
    };
  }, [updateArrows]);

  function scroll(dir: 1 | -1) {
    const track = trackRef.current;
    if (!track) return;
    const delta = Math.round(track.clientWidth * 0.8) * dir;
    track.scrollBy({ left: delta, behavior: 'smooth' });
  }

  return (
    <section className={cn('group/rail relative', className)} aria-label={title}>
      {/* Title row */}
      <div className="mb-4 flex items-end justify-between px-1">
        <div>
          {eyebrow && (
            <p className="font-hud text-aurora text-[10px] uppercase tracking-[0.4em]">{eyebrow}</p>
          )}
          <h2 className="font-display text-text-primary mt-1 text-2xl font-bold sm:text-3xl">
            {title}
          </h2>
        </div>
        {more && (
          <Link
            href={more.href}
            className="font-hud text-text-muted hover:text-aurora text-[10px] uppercase tracking-widest transition-colors"
          >
            {more.label ?? '查看更多 →'}
          </Link>
        )}
      </div>

      {/* Track + edge fade + arrows */}
      <div className="relative">
        <div
          ref={trackRef}
          className={cn(
            'flex gap-4 overflow-x-auto pb-2',
            // scroll-snap so cards land flush
            'snap-x snap-mandatory',
            // hide scrollbar but stay scrollable
            'scrollbar-none [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          )}
        >
          {children}
        </div>

        {/* Edge fades */}
        <div
          aria-hidden="true"
          className={cn(
            'from-bg-void/95 pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r to-transparent transition-opacity duration-200',
            canLeft ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            'from-bg-void/95 pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l to-transparent transition-opacity duration-200',
            canRight ? 'opacity-100' : 'opacity-0',
          )}
        />

        {/* Arrows (desktop only — mobile swipes) */}
        <button
          type="button"
          aria-label="向前滚动"
          onClick={() => scroll(-1)}
          disabled={!canLeft}
          className={cn(
            'absolute left-2 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center md:flex',
            'border-border bg-bg-deep/80 text-text-primary backdrop-blur-glass rounded-full border',
            'ease-nebula transition-all duration-200',
            'opacity-0 group-hover/rail:opacity-100',
            'hover:border-aurora hover:bg-bg-deep cursor-pointer',
            'disabled:cursor-not-allowed disabled:opacity-0',
          )}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="向后滚动"
          onClick={() => scroll(1)}
          disabled={!canRight}
          className={cn(
            'absolute right-2 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center md:flex',
            'border-border bg-bg-deep/80 text-text-primary backdrop-blur-glass rounded-full border',
            'ease-nebula transition-all duration-200',
            'opacity-0 group-hover/rail:opacity-100',
            'hover:border-aurora hover:bg-bg-deep cursor-pointer',
            'disabled:cursor-not-allowed disabled:opacity-0',
          )}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
}

/**
 * Slot wrapper to apply scroll-snap + width to each rail child.
 * Server-rendering friendly (pure JSX, no hooks).
 */
export function MovieRailItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('shrink-0 snap-start', className ?? 'w-[44vw] sm:w-44 md:w-48 lg:w-52')}>
      {children}
    </div>
  );
}
