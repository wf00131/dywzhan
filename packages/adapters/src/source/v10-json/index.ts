/**
 * JsonV10Adapter — the apple-CMS V10 JSON protocol implementation.
 *
 * Spec: docs/05-collector-integration.md §2.
 * Interface: ../types.ts.
 */

import type {
  AdapterCtx,
  HealthReport,
  ListParams,
  RawCategory,
  RawListPage,
  RawVod,
  SourceAdapter,
} from '../types.js';
import { buildUrl, parsePlayLines, parseYear, stripHtml } from './parse.js';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

/** Subset of the V10 row we actually consume. Forward-compat by ignoring extras. */
export interface V10Row {
  vod_id: number | string;
  vod_name: string;
  vod_sub?: string;
  vod_en?: string;
  vod_pic?: string;
  vod_blurb?: string;
  vod_content?: string;
  vod_remarks?: string;
  vod_year?: string | number;
  vod_area?: string;
  vod_lang?: string;
  vod_director?: string;
  vod_actor?: string;
  vod_play_from?: string;
  vod_play_url?: string;
  vod_score?: string | number;
  vod_time?: string;
  vod_total?: number | string;
  vod_serial?: string | number;
  vod_status?: number | string;
  type_id: number | string;
  type_name: string;
}

interface V10ListResponse {
  code?: number;
  msg?: string;
  page?: number | string;
  pagecount?: number | string;
  limit?: number | string;
  total?: number | string;
  list?: V10Row[];
  class?: Array<{ type_id: number | string; type_name: string; type_pid?: number | string }>;
}

export class JsonV10Adapter implements SourceAdapter {
  readonly protocol = 'V10_JSON' as const;

  /**
   * Hook for callers that want per-item parse warnings surfaced (e.g. into
   * CollectLog). Default no-op so the adapter stays pure for tests.
   */
  constructor(private readonly onWarn: (msg: string) => void = () => {}) {}

  async fetchCategories(ctx: AdapterCtx): Promise<RawCategory[]> {
    // V10 returns categories under `class` on the same endpoint. We hit ?ac=list
    // (no `detail`) to keep the response small.
    const json = await this.fetchJson(buildUrl(ctx.apiUrl, { ac: 'list' }), ctx);
    const classes = json.class ?? [];
    return classes.map((c) => {
      const out: RawCategory = {
        sourceTypeId: String(c.type_id),
        sourceTypeName: c.type_name,
      };
      if (c.type_pid !== undefined && c.type_pid !== '0' && Number(c.type_pid) !== 0) {
        out.parentId = String(c.type_pid);
      }
      return out;
    });
  }

  async fetchList(params: ListParams, ctx: AdapterCtx): Promise<RawListPage> {
    const query: Record<string, string> = { ac: 'detail' };
    if (params.hours !== undefined) query.h = String(params.hours);
    if (params.typeId) query.t = params.typeId;
    query.pg = String(params.page ?? 1);
    if (params.pageSize) query.pagesize = String(params.pageSize);

    const json = await this.fetchJson(buildUrl(ctx.apiUrl, query), ctx);
    if (json.code !== 1) {
      throw new V10ProtocolError(`V10 returned code=${json.code}: ${json.msg ?? '(no msg)'}`);
    }

    return {
      page: toInt(json.page) ?? 1,
      pageCount: toInt(json.pagecount) ?? 1,
      total: toInt(json.total) ?? 0,
      items: (json.list ?? []).map((row) => this.mapVod(row)),
    };
  }

  /**
   * V10 ships detail in the list response (`ac=detail`). For protocols that
   * split list/detail this is the override point.
   */
  async fetchDetail(_ids: string[], _ctx: AdapterCtx): Promise<RawVod[]> {
    return [];
  }

  async healthCheck(ctx: AdapterCtx): Promise<HealthReport> {
    const start = Date.now();
    try {
      const json = await this.fetchJson(buildUrl(ctx.apiUrl, { ac: 'list', pg: '1' }), ctx);
      const ok = json.code === 1;
      const report: HealthReport = {
        ok,
        latencyMs: Date.now() - start,
      };
      if (!ok) report.error = `code=${json.code} msg=${json.msg ?? ''}`;
      const reported = toInt(json.total);
      if (reported !== undefined) report.totalReported = reported;
      return report;
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Map a single V10 row to the protocol-neutral RawVod. */
  mapVod(row: V10Row): RawVod {
    const lines = parsePlayLines(row.vod_play_from ?? '', row.vod_play_url ?? '', {
      onWarn: this.onWarn,
    });

    const titleAlt = row.vod_sub?.trim() || row.vod_en?.trim() || undefined;
    const intro = stripHtml(row.vod_blurb || row.vod_content);

    return {
      sourceId: String(row.vod_id),
      title: row.vod_name,
      ...(titleAlt !== undefined && { titleAlt }),
      ...(parseYear(row.vod_year) !== undefined && { year: parseYear(row.vod_year)! }),
      ...(row.vod_area && { region: row.vod_area }),
      ...(row.vod_lang && { language: row.vod_lang }),
      ...(row.vod_director && { director: row.vod_director }),
      ...(row.vod_actor && { cast: row.vod_actor }),
      ...(intro && { intro }),
      ...(row.vod_pic && { poster: row.vod_pic }),
      ...(parseRating(row.vod_score) !== undefined && { rating: parseRating(row.vod_score)! }),
      sourceTypeName: row.type_name,
      sourceTypeId: String(row.type_id),
      episodes: lines[0]?.episodes ?? [],
      lines,
      raw: row,
    };
  }

  // ---------- private ----------

  private async fetchJson(url: string, ctx: AdapterCtx): Promise<V10ListResponse> {
    const headers: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': ctx.userAgent ?? DEFAULT_UA,
    };
    if (ctx.referer) headers.Referer = ctx.referer;

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), ctx.timeoutMs);
    if (ctx.signal) {
      // Forward an external abort to ours so cleanup still runs.
      ctx.signal.addEventListener('abort', () => ac.abort(), { once: true });
    }

    try {
      const res = await ctx.fetcher(url, { headers, signal: ac.signal });
      if (!res.ok) {
        throw new V10HttpError(`HTTP ${res.status} from ${redactUrl(url)}`);
      }
      // Some V10 deployments return text/plain or text/html with JSON body.
      const text = await res.text();
      try {
        return JSON.parse(text) as V10ListResponse;
      } catch {
        throw new V10ProtocolError(`malformed JSON from ${redactUrl(url)}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

// ---------- helpers ----------

function toInt(v: number | string | null | undefined): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

function parseRating(v: string | number | null | undefined): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return undefined;
  // V10 ratings are usually 0-10. Clamp out-of-band gracefully.
  if (n < 0 || n > 10) return undefined;
  return Math.round(n * 10) / 10;
}

/** Strip query string from logs to avoid leaking incremental params or tokens. */
function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return '<invalid url>';
  }
}

// ---------- errors ----------

export class V10ProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'V10ProtocolError';
  }
}

export class V10HttpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'V10HttpError';
  }
}
