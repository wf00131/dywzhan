'use client';

/**
 * HeroCarousel — top-of-home focal carousel.
 *
 * Spec: docs/01-frontend-design.md §四.1 (Hero 视差星云 + 焦点轮播，自动 6s 切换；
 * 用户操作后暂停 30s).
 *
 * State machine:
 *   idle → tick every 6s → next slide → repeat
 *   user clicks dot / arrow → pause 30s → resume idle ticks
 *   tab hidden → pause; tab visible → resume
 *
 * Reduced-motion: skip auto-rotation entirely; user can still click dots /
 * arrows. CSS transitions also opt out via the global rule in globals.css.
 *
 * No video preview yet (depends on P7 player). Backdrop is a still image
 * with the OLED gradient overlay.
 */
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { cn, GlowButton, RatingStar } from '@nebula/ui';

export interface HeroSlide {
  slug: string;
  title: string;
  titleAlt: string | null;
  intro: string | null;
  backdrop: string | null;
  poster: string | null;
  year: number | null;
  region: string | null;
  rating: number | null;
}

export interface HeroCarouselProps {
  slides: HeroSlide[];
  /** Auto-rotation interval in ms. Default 6000 per design spec. */
  intervalMs?: number;
  /** How long to pause auto-rotation after a manual interaction. Default 30s. */
  pauseMs?: number;
}

export function HeroCarousel({ slides, intervalMs = 6000, pauseMs = 30_000 }: HeroCarouselProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pauseTimerRef = useRef<number | null>(null);

  const safeSlides = slides.length > 0 ? slides : [];
  const total = safeSlides.length;

  const goTo = useCallback(
    (next: number) => {
      if (total === 0) return;
      setIndex(((next % total) + total) % total);
    },
    [total],
  );

  const interact = useCallback(() => {
    setPaused(true);
    if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = window.setTimeout(() => setPaused(false), pauseMs);
  }, [pauseMs]);

  // Auto-rotate
  useEffect(() => {
    if (total < 2 || paused) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setIndex((i) => (i + 1) % total);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [total, paused, intervalMs]);

  // Cleanup pause timer on unmount
  useEffect(() => {
    return () => {
      if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
    };
  }, []);

  if (total === 0) return null;
  const slide = safeSlides[index]!;

  return (
    <section
      className="relative h-[70vh] min-h-[440px] w-full overflow-hidden"
      aria-roledescription="carousel"
      aria-label="精选影视"
    >
      {/* Crossfade slides */}
      {safeSlides.map((s, i) => (
        <div
          key={s.slug}
          className={cn(
            'ease-nebula absolute inset-0 transition-opacity duration-700',
            i === index ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
          aria-hidden={i !== index}
        >
          {s.backdrop || s.poster ? (
            <Image
              src={s.backdrop ?? s.poster ?? ''}
              alt=""
              fill
              priority={i === 0}
              sizes="100vw"
              className="object-cover object-top"
              unoptimized={(s.backdrop ?? s.poster ?? '').includes('hongniuzyimage.com')}
            />
          ) : (
            <div className="bg-grad-nebula absolute inset-0" />
          )}
          {/* Gradient overlay for text legibility */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(7,9,27,0.2) 0%, rgba(7,9,27,0.6) 60%, rgba(0,0,0,0.95) 100%)',
            }}
          />
        </div>
      ))}

      {/* Foreground content */}
      <div className="relative z-10 mx-auto flex h-full max-w-6xl items-end px-6 pb-16 sm:px-10 lg:px-20">
        <div className="max-w-2xl space-y-4">
          <p className="font-hud text-aurora text-[10px] uppercase tracking-[0.4em]">
            ▸ FEATURED · {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </p>
          <h1 className="font-display text-text-primary text-4xl font-black leading-tight sm:text-6xl lg:text-7xl">
            {slide.title}
          </h1>
          {slide.titleAlt && (
            <p className="font-heading text-text-muted line-clamp-1 text-base sm:text-lg">
              {slide.titleAlt}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <RatingStar value={slide.rating} />
            {slide.year && <span className="font-hud text-text-muted text-xs">{slide.year}</span>}
            {slide.region && (
              <span className="font-hud text-text-muted text-xs">{slide.region}</span>
            )}
          </div>
          {slide.intro && (
            <p className="font-body text-text-muted line-clamp-2 max-w-xl text-sm sm:text-base">
              {slide.intro}
            </p>
          )}
          <div className="flex items-center gap-3 pt-2">
            <Link href={`/vod/${slide.slug}`} aria-label={`查看《${slide.title}》详情`}>
              <GlowButton size="lg" icon={<Play className="h-4 w-4 fill-current" />}>
                立即观看
              </GlowButton>
            </Link>
            <Link href={`/vod/${slide.slug}`}>
              <GlowButton size="lg" variant="glass">
                了解更多
              </GlowButton>
            </Link>
          </div>
        </div>
      </div>

      {/* Arrows */}
      {total > 1 && (
        <>
          <button
            type="button"
            aria-label="上一张"
            onClick={() => {
              interact();
              goTo(index - 1);
            }}
            className="border-border bg-bg-deep/60 text-text-primary backdrop-blur-glass hover:border-aurora hover:bg-bg-deep absolute left-4 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 md:flex"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            aria-label="下一张"
            onClick={() => {
              interact();
              goTo(index + 1);
            }}
            className="border-border bg-bg-deep/60 text-text-primary backdrop-blur-glass hover:border-aurora hover:bg-bg-deep absolute right-4 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 md:flex"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </>
      )}

      {/* Dots */}
      {total > 1 && (
        <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2">
          {safeSlides.map((s, i) => (
            <button
              key={s.slug}
              type="button"
              aria-label={`第 ${i + 1} 张`}
              aria-current={i === index}
              onClick={() => {
                interact();
                goTo(i);
              }}
              className={cn(
                'ease-nebula h-1.5 cursor-pointer rounded-full transition-all duration-300',
                i === index ? 'bg-aurora w-8' : 'bg-text-dim hover:bg-text-muted w-3',
              )}
            />
          ))}
        </div>
      )}
    </section>
  );
}
