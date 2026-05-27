import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /**
   * Visual density.
   * - `default`: 24px padding (use for cards with both heading + body)
   * - `compact`: 16px padding (use for inline lists / chips)
   * - `flush`: 0 padding (use when child handles its own padding, e.g. media)
   */
  variant?: 'default' | 'compact' | 'flush';
  /** Lift card on hover with scale + glow border. Disabled by default — opt in
   *  per spec §3.4 (cards on the home rail hover, dialogs / static panels don't). */
  interactive?: boolean;
  /** Visible glow tint on the border. `aurora` matches the design CTA pair. */
  glow?: 'none' | 'aurora' | 'plasma';
}

/**
 * GlassCard — the foundational glassmorphism surface.
 *
 * Spec: docs/01-frontend-design.md §一 (glass blur 18px) + §二 (border-glow).
 * The inner glow border is a 1px border on top of `--surface-glass`; the
 * actual blur is the body backdrop (set in globals.css). Hovering an
 * interactive card lifts it 2px with an aurora-tinted ring.
 */
export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(function GlassCard(
  { children, className, variant = 'default', interactive = false, glow = 'none', ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        // Base surface
        'rounded-glass bg-surface-glass backdrop-blur-glass text-text-primary border',
        'border-border', // 1px inner glow
        // Padding scale
        variant === 'default' && 'p-6',
        variant === 'compact' && 'p-4',
        variant === 'flush' && 'p-0',
        // Optional glow accent
        glow === 'aurora' && 'shadow-[0_0_24px_-12px_rgba(167,139,250,0.55)]',
        glow === 'plasma' && 'shadow-[0_0_24px_-12px_rgba(34,211,238,0.55)]',
        // Interactive hover (Tailwind transitions only — full motion lives in
        // motion-wrapped wrappers, see MovieCard in apps/web)
        interactive &&
          'ease-nebula hover:border-aurora cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_32px_-8px_rgba(167,139,250,0.45)]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});
