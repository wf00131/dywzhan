import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { cn } from '../lib/cn.js';

/**
 * GlowButton — primary CTA / secondary action button.
 *
 * Spec: docs/01-frontend-design.md §二 (CTA gradient super-nova → aurora)
 * + §六 (200ms ease-out on hover).
 *
 * Variants:
 *   - `cta`     : super-nova → aurora gradient (use for "立即播放" / "登录")
 *   - `glass`   : transparent glass surface (use for "收藏" / "分享")
 *   - `ghost`   : zero-chrome, just text + hover underline (use for "返回")
 *   - `aurora`  : flat aurora fill (use for filter chips' active state)
 *
 * Sizes: sm (h-8 / 14px) / md (h-10 / 14px) / lg (h-12 / 16px). Default = md.
 */
const buttonStyles = cva(
  cn(
    'inline-flex items-center justify-center gap-2 rounded-glass font-hud uppercase tracking-widest',
    'transition-all duration-200 ease-nebula',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aurora focus-visible:ring-offset-2 focus-visible:ring-offset-bg-deep',
    'disabled:cursor-not-allowed disabled:opacity-40',
    'cursor-pointer',
  ),
  {
    variants: {
      variant: {
        cta: cn(
          'bg-grad-cta text-text-primary border border-transparent',
          'hover:opacity-95 hover:scale-[1.015]',
          'shadow-[0_8px_24px_-8px_rgba(225,29,72,0.55)]',
        ),
        glass: cn(
          'border border-border bg-surface-glass text-text-primary backdrop-blur-glass',
          'hover:border-aurora hover:bg-white/[0.08]',
        ),
        ghost: cn(
          'border border-transparent text-text-muted',
          'hover:text-text-primary hover:bg-white/[0.04]',
        ),
        aurora: cn(
          'border border-transparent bg-aurora/90 text-bg-void',
          'hover:bg-aurora hover:scale-[1.015]',
        ),
      },
      size: {
        sm: 'h-8 px-3 text-[10px]',
        md: 'h-10 px-5 text-xs',
        lg: 'h-12 px-7 text-sm',
      },
    },
    defaultVariants: {
      variant: 'cta',
      size: 'md',
    },
  },
);

export interface GlowButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonStyles> {
  /** Optional leading icon (e.g. lucide-react icon component). */
  icon?: ReactNode;
}

export const GlowButton = forwardRef<HTMLButtonElement, GlowButtonProps>(function GlowButton(
  { className, variant, size, icon, children, ...rest },
  ref,
) {
  return (
    <button ref={ref} className={cn(buttonStyles({ variant, size }), className)} {...rest}>
      {icon}
      {children}
    </button>
  );
});

export { buttonStyles };
