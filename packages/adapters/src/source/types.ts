/**
 * SourceAdapter — collect-protocol abstraction.
 *
 * Each protocol (V10_JSON / V10_XML / CUSTOM) implements this interface so
 * collector business code stays protocol-agnostic.
 *
 * Spec: docs/05-collector-integration.md §1.
 */

export type CollectProtocolLiteral = 'V10_JSON' | 'V10_XML' | 'CUSTOM';

export interface SourceAdapter {
  readonly protocol: CollectProtocolLiteral;

  /** Pull category list — used once when first onboarding a collector. */
  fetchCategories(ctx: AdapterCtx): Promise<RawCategory[]>;

  /** Pull a list page — supports pagination + incremental params. */
  fetchList(params: ListParams, ctx: AdapterCtx): Promise<RawListPage>;

  /**
   * Pull detail by IDs. The V10 JSON impl returns []; reserved for protocols
   * that separate list and detail endpoints.
   */
  fetchDetail(ids: string[], ctx: AdapterCtx): Promise<RawVod[]>;

  /** Health probe — scheduler runs every 10 minutes. */
  healthCheck(ctx: AdapterCtx): Promise<HealthReport>;
}

export interface AdapterCtx {
  apiUrl: string;
  referer?: string;
  userAgent?: string;
  timeoutMs: number;
  /** Inject for tests; production passes globalThis.fetch. */
  fetcher: typeof fetch;
  /** Optional abort signal — propagated from BullMQ job cancellation. */
  signal?: AbortSignal;
}

export interface ListParams {
  /** Hours-back incremental window. Mutually exclusive with `typeId` in practice. */
  hours?: number;
  /** Source-side category id (V10 `t`). */
  typeId?: string;
  /** 1-based page number. */
  page?: number;
  /** Items per page (server may ignore; V10 default 30). */
  pageSize?: number;
}

export interface RawListPage {
  page: number;
  pageCount: number;
  total: number;
  items: RawVod[];
}

export interface RawVod {
  /** Source-side primary id. Written to `VodSource.sourceCode` (with line suffix). */
  sourceId: string;
  title: string;
  titleAlt?: string;
  year?: number;
  region?: string;
  language?: string;
  director?: string;
  cast?: string;
  intro?: string;
  poster?: string;
  /** Minutes. */
  duration?: number;
  rating?: number;
  /** Source-side category name (e.g. "动作片"). */
  sourceTypeName: string;
  sourceTypeId: string;
  /**
   * Convenience: episodes of the FIRST line. Equivalent to `lines[0]?.episodes`.
   * Kept so callers that don't care about multi-line can stay simple.
   */
  episodes: RawEpisode[];
  /** All available source lines. Each line maps to a VodSource row in DB. */
  lines: RawSourceLine[];
  /** Original payload. Kept for debugging and forward-compat. */
  raw: unknown;
}

export interface RawSourceLine {
  /** Line name from `vod_play_from`. Becomes `VodSource.qualityTag`. */
  name: string;
  episodes: RawEpisode[];
}

export interface RawEpisode {
  index: number; // 1-based
  title?: string;
  url: string;
  /** Pre-flagged when the URL looks like an iframe / encrypted player. */
  needParse?: boolean;
}

export interface RawCategory {
  sourceTypeId: string;
  sourceTypeName: string;
  parentId?: string;
}

export interface HealthReport {
  ok: boolean;
  latencyMs: number;
  /** Sanitized error description; never include tokens / referer values. */
  error?: string;
  totalReported?: number;
}
