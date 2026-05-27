/**
 * Admin write-side API contracts (spec §4 + §5 + §8).
 *
 * This file defines the request/response schemas for admin endpoints. The
 * RBAC permission required for each endpoint is documented in inline comments
 * and enforced by `requirePermission` middleware in @nebula/auth/rbac.
 *
 * Routes are grouped in /api/v1/admin/*. The full HTTP routing table is
 * declared in apps/web (P9). This contract file stays transport-agnostic.
 */
import { z } from 'zod';

import { cuidSchema, slugSchema } from './common.js';
import { vodTypeSchema } from './vod.js';

// ===== Admin · Vod =====

/** PATCH /api/v1/admin/vod/[id] — needs `vod:edit`. */
export const adminUpdateVodRequestSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  titleAlt: z.string().max(200).nullable().optional(),
  intro: z.string().max(5000).nullable().optional(),
  director: z.string().max(200).nullable().optional(),
  cast: z.string().max(2000).nullable().optional(),
  poster: z.string().url().nullable().optional(),
  backdrop: z.string().url().nullable().optional(),
  rating: z.number().min(0).max(10).nullable().optional(),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  region: z.string().max(50).nullable().optional(),
  language: z.string().max(50).nullable().optional(),
});

/** POST /api/v1/admin/vod/[id]/publish — needs `vod:publish`. */
export const adminPublishVodRequestSchema = z.object({
  published: z.boolean(),
});

/** POST /api/v1/admin/vod/merge — needs `vod:merge`. */
export const adminMergeVodRequestSchema = z.object({
  targetId: cuidSchema,
  sourceIds: z.array(cuidSchema).min(1).max(20),
});

// ===== Admin · Collector =====

export const collectProtocolSchema = z.enum(['V10_JSON', 'V10_XML', 'CUSTOM']);

/** POST /api/v1/admin/collectors — needs `collect:edit`. */
export const adminCreateCollectorRequestSchema = z.object({
  name: z.string().min(1).max(80),
  apiUrl: z.string().url(),
  protocol: collectProtocolSchema.default('V10_JSON'),
  weight: z.number().int().min(0).max(100).default(50),
  schedule: z
    .string()
    .regex(/^(\S+\s+){4}\S+$/, 'invalid cron expression')
    .nullable()
    .optional(),
  proxyMode: z.enum(['NONE', 'EDGE_WORKER']).default('NONE'),
  referer: z.string().nullable().optional(),
  userAgent: z.string().nullable().optional(),
  rateLimit: z.number().int().min(1).max(50).default(5),
  timeoutMs: z.number().int().min(1000).max(60_000).default(10_000),
});

export const adminUpdateCollectorRequestSchema = adminCreateCollectorRequestSchema.partial();

/** POST /api/v1/admin/collectors/[id]/run — needs `collect:run`. */
export const adminRunCollectorRequestSchema = z.object({
  type: z.enum(['FULL', 'INCREMENTAL_HOUR', 'INCREMENTAL_CATEGORY', 'MANUAL']),
  /** Hours back for INCREMENTAL_HOUR. */
  hours: z.number().int().positive().optional(),
  /** Source-side type id for INCREMENTAL_CATEGORY. */
  sourceTypeId: z.string().optional(),
});

export const adminRunCollectorResponseSchema = z.object({
  jobId: cuidSchema,
});

// ===== Admin · ParserEndpoint =====

/** POST /api/v1/admin/parsers — needs `parser:edit`. */
export const adminCreateParserRequestSchema = z.object({
  name: z.string().min(1).max(80),
  urlTemplate: z.string().regex(/\{url\}/, 'must contain {url} placeholder'),
  priority: z.number().int().min(0).max(100).default(0),
  testUrl: z.string().url().nullable().optional(),
});

export const adminUpdateParserRequestSchema = adminCreateParserRequestSchema.partial();

// ===== Admin · User =====

/** POST /api/v1/admin/users/[id]/role — needs `role:edit`. */
export const adminSetUserRoleRequestSchema = z.object({
  roleId: z.enum(['super', 'ops', 'editor', 'auditor', 'user']),
});

/** POST /api/v1/admin/users/[id]/ban — needs `user:ban`. */
export const adminBanUserRequestSchema = z.object({
  reason: z.string().min(1).max(500),
});

// ===== Admin · Plan / RedeemCode =====

/** POST /api/v1/admin/plans — needs `setting:edit`. */
export const adminUpsertPlanRequestSchema = z.object({
  code: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  description: z.string().max(500).nullable().optional(),
  priceUSD: z.string().regex(/^\d+(\.\d{1,2})?$/),
  priceCNY: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .nullable()
    .optional(),
  durationDays: z.number().int().nonnegative(),
  features: z.record(z.unknown()),
  enabled: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  order: z.number().int().default(0),
});

/** POST /api/v1/admin/redeem-codes — needs `setting:edit`. */
export const adminGenerateRedeemCodesRequestSchema = z.object({
  planId: cuidSchema,
  count: z.number().int().min(1).max(1000),
  prefix: z.string().regex(/^[A-Z0-9]{2,8}$/, 'prefix must be 2-8 uppercase letters/digits'),
  expiresAt: z.coerce.date().optional(),
});

export const adminGenerateRedeemCodesResponseSchema = z.object({
  batchId: cuidSchema,
  count: z.number().int().positive(),
  /** Plain codes — only returned ONCE at generation time. */
  codes: z.array(z.string()),
});

// ===== Admin · Refund =====

/** POST /api/v1/admin/orders/[id]/refund — needs `billing:refund`. */
export const adminRefundRequestSchema = z.object({
  reason: z.string().min(1).max(500),
});

// ===== Admin · Comment / Danmaku audit =====

/** POST /api/v1/admin/comments/[id]/hide — needs `community:audit`. */
export const adminHideCommentRequestSchema = z.object({
  reason: z.string().min(1).max(500),
});

// ===== Admin · Setting =====

/** PUT /api/v1/admin/settings/[key] — needs `setting:edit`. */
export const adminSetSettingRequestSchema = z.object({
  value: z.unknown(),
  category: z.string().min(1).max(40).optional(),
  description: z.string().max(500).optional(),
});

// ===== Admin · Category / Tag CRUD =====

export const adminUpsertCategoryRequestSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1).max(80),
  parentId: cuidSchema.nullable().optional(),
  type: vodTypeSchema.nullable().optional(),
  icon: z.string().nullable().optional(),
  order: z.number().int().default(0),
  enabled: z.boolean().default(true),
});

export const adminUpsertTagRequestSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1).max(40),
});
