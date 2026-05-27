/**
 * CollectorRepository contract.
 *
 * Aggregate root: Collector (third-party resource station).
 * See docs/04-data-model.md §3 and docs/03-spec.md §5.
 */
import type { PaginatedResult, PaginationOffset } from './common.js';

export type CollectorId = string;

export type CollectProtocolLiteral = 'V10_JSON' | 'V10_XML' | 'CUSTOM';
export type ProxyModeLiteral = 'NONE' | 'EDGE_WORKER';

export interface CollectorRecord {
  id: CollectorId;
  name: string;
  apiUrl: string;
  protocol: CollectProtocolLiteral;
  weight: number;
  enabled: boolean;
  schedule: string | null;
  proxyMode: ProxyModeLiteral;
  referer: string | null;
  userAgent: string | null;
  rateLimit: number;
  timeoutMs: number;
  successRate: number;
  totalCount: number;
  lastRunAt: Date | null;
  lastError: string | null;
  cooledUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectorCreateInput {
  name: string;
  apiUrl: string;
  protocol?: CollectProtocolLiteral;
  weight?: number;
  enabled?: boolean;
  schedule?: string | null;
  proxyMode?: ProxyModeLiteral;
  referer?: string | null;
  userAgent?: string | null;
  rateLimit?: number;
  timeoutMs?: number;
}

export type CollectorUpdateInput = Partial<CollectorCreateInput>;

export interface CollectorListParams extends PaginationOffset {
  enabled?: boolean;
  cooled?: boolean;
}

export interface CollectorRepository {
  byId(id: CollectorId): Promise<CollectorRecord | null>;
  list(params?: CollectorListParams): Promise<PaginatedResult<CollectorRecord>>;
  listEligible(): Promise<CollectorRecord[]>; // enabled && !cooledUntil-in-future

  create(input: CollectorCreateInput): Promise<CollectorRecord>;
  update(id: CollectorId, input: CollectorUpdateInput): Promise<CollectorRecord>;
  enable(id: CollectorId): Promise<void>;
  disable(id: CollectorId): Promise<void>;

  recordRun(
    id: CollectorId,
    result: { success: boolean; error?: string | null; insertedDelta?: number },
  ): Promise<void>;
  cool(id: CollectorId, until: Date): Promise<void>;
  uncool(id: CollectorId): Promise<void>;
}
