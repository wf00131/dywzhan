/**
 * PlanRepository contract.
 *
 * Membership tiers (FREE / MONTHLY / QUARTERLY / YEARLY / LIFETIME) plus the
 * features matrix in `Plan.features` JSON. See docs/04-data-model.md §5.1.
 */

export type PlanId = string;
export type PlanCode = 'FREE' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'LIFETIME' | string;

export interface PlanFeatures {
  adFree: boolean;
  maxQuality: '720p' | '1080p' | '4k' | 'dolby';
  maxDevices: number;
  offlineDownload: boolean;
  preRollSkip: boolean;
  danmakuPrivilege: boolean;
  earlyAccess: boolean;
  exclusiveBadge?: string;
  customNotes?: string;
}

export interface PlanRecord {
  id: PlanId;
  code: PlanCode;
  name: string;
  description: string | null;
  /** Decimal serialized as string to preserve precision across the wire. */
  priceUSD: string;
  priceCNY: string | null;
  durationDays: number;
  features: PlanFeatures;
  enabled: boolean;
  isDefault: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlanRepository {
  byId(id: PlanId): Promise<PlanRecord | null>;
  byCode(code: PlanCode): Promise<PlanRecord | null>;
  defaultPlan(): Promise<PlanRecord | null>;
  listEnabled(): Promise<PlanRecord[]>;
  upsertByCode(
    code: PlanCode,
    input: Omit<PlanRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<PlanRecord>;
}
