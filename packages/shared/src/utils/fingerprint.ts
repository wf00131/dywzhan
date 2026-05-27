/**
 * Vod fingerprint — used by the collector to dedup multi-source ingest.
 *
 * The full algorithm spec lives in docs/04-data-model.md §3.6.
 * Algorithm:
 *   1. Normalize title via NFKC, lowercase, strip whitespace, strip punctuation.
 *   2. Take first director (split on common comma-like separators).
 *   3. SHA-1 hash of `<title>:<year>:<firstDirector>`.
 *
 * Two Vods produce the same fingerprint iff they are the same work.
 *
 * Edge cases:
 *   - Same title, different year (e.g. remakes) → different fingerprints. ✓
 *   - HK + mainland release of same year (e.g. "色，戒") → same fingerprint;
 *     they merge to one Vod with both lines kept. ✓
 *   - Multi-director credits → only the first director participates in the
 *     hash so co-directed films stay stable across source variations.
 */
import { createHash } from 'node:crypto';

/** Punctuation/decorative chars stripped before hashing. */
const PUNCT_RE = /[【】《》「」『』"“”‘’『』·•・…—–\-_~`@#$%^&*()+=|\\/[\]{}<>?:;.,!]/g;

/** Director list separators we consider when picking "first director". */
const DIRECTOR_SEP_RE = /[，,、|/&]/;

export function normalizeTitle(input: string | null | undefined): string {
  if (!input) return '';
  return input.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, '').replace(PUNCT_RE, '');
}

export function firstDirector(input: string | null | undefined): string {
  if (!input) return '';
  const head = input.split(DIRECTOR_SEP_RE)[0] ?? '';
  return normalizeTitle(head);
}

export interface FingerprintInput {
  title: string;
  year?: number | null;
  director?: string | null;
  /** titleAlt is intentionally NOT part of the fingerprint — see docs §3.6. */
  titleAlt?: string | null;
}

export function fingerprintOf(input: FingerprintInput): string {
  const key = [normalizeTitle(input.title), input.year ?? '', firstDirector(input.director)].join(
    ':',
  );
  return createHash('sha1').update(key, 'utf8').digest('hex');
}
