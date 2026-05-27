import { forwardRef, type ButtonHTMLAttributes } from 'react';

import { cn } from '../lib/cn.js';

export interface FilterChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/**
 * FilterChip — sticky filter row item used on /list/[type].
 *
 * Spec: docs/01-frontend-design.md §四.4 (类型/地区/年份/排序 sticky chips).
 * Active state uses aurora pill; inactive uses glass surface.
 *
 * Buttons (not anchors) on purpose — list filters are state-only and update
 * the URL via shallow routing inside the page component (no full nav).
 */
export const FilterChip = forwardRef<HTMLButtonElement, FilterChipProps>(function FilterChip(
  { className, active = false, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      className={cn(
        'ease-nebula inline-flex h-8 items-center rounded-full px-4 text-xs font-medium transition-all duration-200',
        'focus-visible:ring-aurora focus-visible:ring-offset-bg-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        active
          ? 'bg-aurora/90 text-bg-void shadow-[0_4px_16px_-6px_rgba(167,139,250,0.6)]'
          : 'border-border bg-surface-glass text-text-muted backdrop-blur-glass hover:border-aurora hover:text-text-primary border',
        'cursor-pointer',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
