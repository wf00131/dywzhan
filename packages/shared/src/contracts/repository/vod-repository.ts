/**
 * VodRepository contract.
 *
 * Aggregate root: Vod (movies / series / anime / variety / docs / shorts).
 * See docs/04-data-model.md §1 and §11.
 *
 * Implementation lives in @nebula/db/src/repository/vod-repository.ts.
 * Business code MUST depend on this interface, never on the concrete class.
 */
import type { PaginatedResult, PaginationOffset, SortParams } from './common.js';

export type VodId = string;
export type VodSlug = string;

export type VodTypeLiteral = 'MOVIE' | 'SERIES' | 'ANIME' | 'VARIETY' | 'DOC' | 'SHORT';
export type VodStatusLiteral = 'ONGOING' | 'FINISHED' | 'UPCOMING';
export type VodSortField = 'createdAt' | 'hot' | 'rating' | 'releaseDate' | 'updatedAt';

export interface VodSummary {
  id: VodId;
  slug: VodSlug;
  title: string;
  titleAlt: string | null;
  year: number | null;
  region: string | null;
  rating: number | null;
  type: VodTypeLiteral;
  status: VodStatusLiteral;
  poster: string | null;
  hot: number;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Full detail bundle — adds prose fields + taxonomy joins for /vod/[slug]. */
export interface VodDetailRecord extends VodSummary {
  backdrop: string | null;
  trailer: string | null;
  intro: string | null;
  director: string | null;
  cast: string | null;
  duration: number | null;
  language: string | null;
  releaseDate: Date | null;
  ratingCount: number;
  categories: Array<{ id: string; slug: string; name: string }>;
  tags: Array<{ id: string; slug: string; name: string }>;
}

/** VodSource enriched with collector name + counters — for /vod/[slug]/sources. */
export interface VodSourceRecord {
  id: string;
  collectorId: string;
  collectorName: string;
  qualityTag: string | null;
  priority: number;
  health: number;
  episodeCount: number;
}

/** VodEpisode trimmed for public consumption — for /vod/[slug]/episodes. */
export interface VodEpisodeRecord {
  id: string;
  index: number;
  title: string | null;
  needParse: boolean;
  duration: number | null;
}

export interface VodCreateInput {
  slug: string;
  title: string;
  titleAlt?: string | null;
  year?: number | null;
  region?: string | null;
  language?: string | null;
  duration?: number | null;
  rating?: number | null;
  type: VodTypeLiteral;
  status?: VodStatusLiteral;
  poster?: string | null;
  backdrop?: string | null;
  intro?: string | null;
  director?: string | null;
  cast?: string | null;
  releaseDate?: Date | null;
  fingerprint: string;
  isPublished?: boolean;
}

export type VodUpdateInput = Partial<Omit<VodCreateInput, 'fingerprint'>>;

export interface VodListParams extends PaginationOffset, SortParams<VodSortField> {
  type?: VodTypeLiteral;
  region?: string;
  year?: number;
  publishedOnly?: boolean;
  includeDeleted?: boolean;
}

export interface VodRepository {
  // Reads
  byId(id: VodId): Promise<VodSummary | null>;
  bySlug(slug: VodSlug): Promise<VodSummary | null>;
  /** Full detail bundle for /vod/[slug] — includes prose + taxonomy joins. */
  detailBySlug(slug: VodSlug): Promise<VodDetailRecord | null>;
  byFingerprint(fingerprint: string): Promise<VodSummary | null>;
  list(params?: VodListParams): Promise<PaginatedResult<VodSummary>>;
  listHot(type?: VodTypeLiteral, limit?: number): Promise<VodSummary[]>;
  listLatest(type?: VodTypeLiteral, limit?: number): Promise<VodSummary[]>;
  count(params?: Omit<VodListParams, 'page' | 'pageSize'>): Promise<number>;
  /** Active sources for a vod, sorted by priority desc / health desc. */
  sourcesByVodId(vodId: VodId): Promise<VodSourceRecord[]>;
  /** Episodes under one source, sorted by index asc. */
  episodesBySourceId(sourceId: string): Promise<VodEpisodeRecord[]>;

  // Writes
  create(input: VodCreateInput): Promise<VodSummary>;
  update(id: VodId, input: VodUpdateInput): Promise<VodSummary>;
  publish(id: VodId, published: boolean): Promise<void>;
  softDelete(id: VodId): Promise<void>;
  restore(id: VodId): Promise<void>;
  bumpHot(id: VodId, delta: number): Promise<void>;
}
