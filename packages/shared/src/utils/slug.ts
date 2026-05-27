/**
 * Slug helpers — used to derive SEO-safe URL paths from titles.
 *
 * Two flavours:
 *   - `slugify(title)`         — Latin-only, fails (returns "") on CJK input.
 *   - `slugifyTitle(title, y?)` — drop-in for Vod/Person; never empty (falls
 *     back to a stable hash when no Latin chars survive normalization).
 *
 * The collector calls `slugifyTitle(v.title, v.year)` then deduplicates
 * collisions by appending `-2`, `-3`, … (handled at the Repository layer).
 */
import { createHash } from 'node:crypto';

const NON_SLUG_RE = /[^a-z0-9]+/g;
const TRIM_DASH_RE = /^-+|-+$/g;

export function slugify(input: string): string {
  return (
    input
      .normalize('NFKD')
      // Strip combining marks (accents).
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(NON_SLUG_RE, '-')
      .replace(TRIM_DASH_RE, '')
  );
}

/**
 * Slugify a Vod/Person title. Always returns a non-empty string.
 *
 * Strategy:
 *   1. Try Latin slugification first.
 *   2. If the result is empty (pure CJK title), use a short stable hash of
 *      the original input as the slug body.
 *   3. Optionally append `-<year>` for Vod disambiguation.
 */
export function slugifyTitle(input: string, year?: number | null): string {
  let body = slugify(input);
  if (!body) {
    body = createHash('sha1').update(input, 'utf8').digest('hex').slice(0, 10);
  }
  return year ? `${body}-${year}` : body;
}
