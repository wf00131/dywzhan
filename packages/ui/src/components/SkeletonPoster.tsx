import { cn } from '../lib/cn.js';

export interface SkeletonPosterProps {
  /** Tailwind aspect-ratio class. Default = 2:3 (movie poster). */
  aspect?: 'poster' | 'wide' | 'square';
  className?: string;
}

/**
 * SkeletonPoster — shimmer placeholder for poster grids.
 *
 * Spec: docs/01-frontend-design.md §四.4 (骨架屏) + §六 (animation).
 *
 * Uses CSS animation `aurora-flow` defined in the Tailwind preset so the
 * shimmer obeys `prefers-reduced-motion` (globals.css zeroes it out).
 */
export function SkeletonPoster({ aspect = 'poster', className }: SkeletonPosterProps) {
  const aspectClass =
    aspect === 'poster' ? 'aspect-[2/3]' : aspect === 'wide' ? 'aspect-video' : 'aspect-square';
  return (
    <div
      className={cn(
        'rounded-glass border-border bg-surface-glass backdrop-blur-glass overflow-hidden border',
        aspectClass,
        className,
      )}
      aria-hidden="true"
    >
      <div
        className="animate-aurora-flow h-full w-full"
        style={{
          backgroundImage:
            'linear-gradient(120deg, rgba(255,255,255,0.04) 0%, rgba(167,139,250,0.18) 45%, rgba(255,255,255,0.04) 100%)',
          backgroundSize: '200% 100%',
        }}
      />
    </div>
  );
}
