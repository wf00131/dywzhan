import { Star } from 'lucide-react';

import { cn } from '../lib/cn.js';

export interface RatingStarProps {
  /** 0-10 scale (V10 + douban convention). 0 / null → '暂无评分'. */
  value: number | null | undefined;
  /** When true, render compact form: "8.7" without the icon. */
  compact?: boolean;
  className?: string;
}

/**
 * RatingStar — single-line rating badge.
 *
 * Spec: docs/01-frontend-design.md §五 (通用 RatingStar).
 * Color hierarchy:
 *   ≥ 8.0 → aurora (highlight reel territory)
 *   ≥ 6.0 → text-primary (regular)
 *   < 6.0 → text-dim (de-emphasized)
 *   null  → hidden in compact mode, "暂无评分" otherwise
 */
export function RatingStar({ value, compact = false, className }: RatingStarProps) {
  if (value === null || value === undefined || value === 0) {
    if (compact) return null;
    return <span className={cn('font-hud text-text-dim text-xs', className)}>暂无评分</span>;
  }

  const clamped = Math.max(0, Math.min(10, value));
  const display = clamped.toFixed(1);
  const tone = clamped >= 8 ? 'text-aurora' : clamped >= 6 ? 'text-text-primary' : 'text-text-dim';

  if (compact) {
    return <span className={cn('font-hud text-xs', tone, className)}>{display}</span>;
  }

  return (
    <span
      className={cn('font-hud inline-flex items-center gap-1 text-xs', tone, className)}
      aria-label={`评分 ${display} 分`}
    >
      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
      {display}
    </span>
  );
}
