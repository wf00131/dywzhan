/**
 * Nebula Cinema · UI components barrel.
 *
 * P6 generic components (per docs/01-frontend-design.md §五 通用):
 *   - GlassCard       — base glass surface
 *   - GlowButton      — CTA / glass / ghost / aurora variants
 *   - RatingStar      — 0-10 rating badge with tonal hierarchy
 *   - FilterChip      — sticky filter pill for /list pages
 *   - SkeletonPoster  — poster shimmer placeholder
 *
 * Movie-specific (MovieCard / MovieRail / Top10Rail / BackdropHero / etc) live
 * in apps/web/src/components because they consume @nebula/shared contracts;
 * keeping packages/ui contract-free preserves its drop-in reusability.
 *
 * `cn` re-exported so apps can compose Tailwind classes consistently.
 */

export { GlassCard, type GlassCardProps } from './components/GlassCard.js';
export { GlowButton, buttonStyles, type GlowButtonProps } from './components/GlowButton.js';
export { RatingStar, type RatingStarProps } from './components/RatingStar.js';
export { FilterChip, type FilterChipProps } from './components/FilterChip.js';
export { SkeletonPoster, type SkeletonPosterProps } from './components/SkeletonPoster.js';
export { cn } from './lib/cn.js';
