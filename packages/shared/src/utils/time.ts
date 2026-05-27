/**
 * Time helpers — pure, dependency-free, UTC-stable.
 *
 * Conventions (see docs/04-data-model.md §0.1):
 *   - All DB timestamps are UTC.
 *   - Render-side localization happens at the React tree boundary.
 *   - Never use Date arithmetic with implicit local-tz semantics.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function nowUnixSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * SECOND);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

/**
 * Returns true if `target` lies in the past (strictly less than now). Used by
 * the Cloudflare Worker proxy to reject expired HMAC tokens.
 */
export function isExpired(target: Date | number): boolean {
  const t = target instanceof Date ? target.getTime() : target * SECOND;
  return t < Date.now();
}

/**
 * Format a Date as ISO 8601 with a UTC suffix. Always uses `toISOString()`
 * for stability across timezones.
 */
export function toIsoUtc(date: Date): string {
  return date.toISOString();
}
