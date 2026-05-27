/**
 * Pure parse helpers for the V10 JSON protocol.
 *
 * Each helper is dependency-free, side-effect-free, and 100% unit-testable.
 * The full input contract is documented in docs/05-collector-integration.md §2.
 */

import type { RawEpisode, RawSourceLine } from '../types.js';

// U+FEFF written as Unicode escape so the source file contains no irregular
// whitespace (eslint no-irregular-whitespace). Runtime regex is equivalent.
const BOM_PREFIX = /^\uFEFF/;

/** Strip BOM (U+FEFF), trim, collapse whitespace tails. */
function clean(input: string): string {
  return input.replace(BOM_PREFIX, '').trim();
}

/**
 * Parse `vod_play_from` (line names) + `vod_play_url` (line bodies) into a
 * normalized list of source lines.
 *
 * Edge cases (per spec §2.2):
 *   - Empty or missing input  → []
 *   - Mismatched group count  → use the shorter; surface a warning via logger
 *   - Episode missing `name$` → title=null
 *   - Episode missing `$url`  → skipped
 */
export function parsePlayLines(
  playFrom: string | null | undefined,
  playUrl: string | null | undefined,
  options: { onWarn?: (msg: string) => void } = {},
): RawSourceLine[] {
  const from = playFrom ? clean(playFrom) : '';
  const url = playUrl ? clean(playUrl) : '';
  if (!from || !url) return [];

  const fromGroups = from.split('$$$');
  const urlGroups = url.split('$$$');
  if (fromGroups.length !== urlGroups.length) {
    options.onWarn?.(
      `play_from / play_url group count mismatch (${fromGroups.length} vs ${urlGroups.length}); truncating`,
    );
  }
  const len = Math.min(fromGroups.length, urlGroups.length);

  const lines: RawSourceLine[] = [];
  for (let i = 0; i < len; i++) {
    const name = (fromGroups[i] ?? '').trim() || `line-${i + 1}`;
    const episodes = parseEpisodes(urlGroups[i] ?? '', options);
    lines.push({ name, episodes });
  }
  return lines;
}

function parseEpisodes(body: string, options: { onWarn?: (msg: string) => void }): RawEpisode[] {
  if (!body) return [];
  const segs = body.split('#').filter((s) => s.length > 0);
  const out: RawEpisode[] = [];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i] ?? '';
    const dollarIdx = seg.indexOf('$');
    let title: string | undefined;
    let url: string;
    if (dollarIdx === -1) {
      title = undefined;
      url = seg.trim();
    } else {
      const rawTitle = seg.slice(0, dollarIdx).trim();
      title = rawTitle || undefined;
      url = seg.slice(dollarIdx + 1).trim();
    }
    if (!url) {
      options.onWarn?.(`episode ${i + 1} has empty URL; skipped`);
      continue;
    }
    const ep: RawEpisode = {
      index: out.length + 1,
      url,
      needParse: looksLikeNeedParse(url),
    };
    if (title) ep.title = title;
    out.push(ep);
  }
  return out;
}

/**
 * Heuristic — true when the URL is unlikely to be a direct media stream.
 * False positives are cheap (player will still try direct play first); false
 * negatives mean the player would attempt to play an iframe URL natively
 * which fails fast and falls back to ParserPool.
 */
export function looksLikeNeedParse(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes('.m3u8')) return false;
  if (lower.includes('.mp4')) return false;
  if (lower.includes('.flv')) return false;
  if (lower.includes('.ts')) return false;
  if (lower.includes('iframe')) return true;
  if (lower.includes('player.html')) return true;
  if (lower.includes('embed')) return true;
  if (/[?&]url=/.test(lower)) return true;
  return true;
}

/**
 * Parse `vod_year`. Source data may be a number or a string with leading text
 * (e.g. "2024年"); we extract the first 4-digit run within a sane range.
 */
export function parseYear(input: string | number | null | undefined): number | undefined {
  if (input === null || input === undefined || input === '') return undefined;
  const str = String(input);
  const match = str.match(/(\d{4})/);
  if (!match) return undefined;
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) return undefined;
  return year;
}

/**
 * Strip HTML tags + decode common entities. Used on `vod_blurb` / `vod_content`.
 *
 * NOT a full sanitizer — we strip ALL tags including their content for `<script>`
 * and `<style>`, then drop remaining tags but keep their inner text. The result
 * is plain text suitable for storage; rendering-side never trusts it as HTML.
 */
export function stripHtml(input: string | null | undefined): string | undefined {
  if (!input) return undefined;
  const text = String(input)
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return text || undefined;
}

/**
 * Build a URL with query params. Preserves the path; replaces query of any keys
 * present in `query` while keeping unrelated ones from `base`.
 */
export function buildUrl(base: string, query: Record<string, string>): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(query)) {
    u.searchParams.set(k, v);
  }
  return u.toString();
}
