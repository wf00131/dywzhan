import type { ReactNode } from 'react';

export interface GlassCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * GlassCard · Smoke-test component for the @nebula/ui pipeline.
 *
 * Real glassmorphism variants (with hover, glow border, padding system) land
 * in P6. This minimal version proves Tailwind preset tokens reach the app.
 */
export function GlassCard({ children, className = '' }: GlassCardProps) {
  const base =
    'rounded-glass border border-border bg-surface-glass backdrop-blur-glass p-6 text-text-primary';
  return <div className={`${base} ${className}`}>{children}</div>;
}
