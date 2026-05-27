/**
 * Comment + Danmaku API contracts (spec §8.3 / §8.4).
 *
 * Endpoints:
 *   GET  /api/v1/vod/[slug]/comments?cursor&pageSize     → cursor-paginated
 *   POST /api/v1/vod/[slug]/comments  { content, parentId?, rating? }
 *   POST /api/v1/comments/[id]/like    {}                  → { likeCount }
 *   POST /api/v1/comments/[id]/report  { reason, detail? }
 *   GET  /api/v1/vod/[slug]/danmakus?ep&from&to            → Danmaku[]
 *   POST /api/v1/vod/[slug]/danmakus  { episodeIndex, time, text, color?, mode? }
 */
import { z } from 'zod';

import { cuidSchema, cursorPaginationSchema, paginatedResultSchema } from './common.js';

// ----- Comment -----

export const commentStatusSchema = z.enum(['VISIBLE', 'HIDDEN', 'PENDING', 'DELETED']);

export const commentSchema = z.object({
  id: cuidSchema,
  userId: cuidSchema,
  userName: z.string().nullable(),
  userAvatar: z.string().nullable(),
  parentId: cuidSchema.nullable(),
  rootId: cuidSchema.nullable(),
  content: z.string(),
  rating: z.number().int().min(1).max(10).nullable(),
  likeCount: z.number().int().nonnegative(),
  replyCount: z.number().int().nonnegative(),
  status: commentStatusSchema,
  createdAt: z.coerce.date(),
});
export type Comment = z.infer<typeof commentSchema>;

export const listCommentsRequestSchema = cursorPaginationSchema.extend({
  parentId: cuidSchema.nullish(), // null/undef = top-level only
});
export const listCommentsResponseSchema = paginatedResultSchema(commentSchema);

export const createCommentRequestSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  parentId: cuidSchema.optional(),
  rating: z.number().int().min(1).max(10).optional(),
});
export const createCommentResponseSchema = z.object({ comment: commentSchema });

export const likeCommentResponseSchema = z.object({
  likeCount: z.number().int().nonnegative(),
});

export const reportReasonSchema = z.enum([
  'SPAM',
  'PORN',
  'POLITICS',
  'HARASSMENT',
  'COPYRIGHT',
  'OTHER',
]);

export const reportRequestSchema = z.object({
  reason: reportReasonSchema,
  detail: z.string().trim().max(500).optional(),
});

// ----- Danmaku -----

export const danmakuModeSchema = z.enum(['SCROLL', 'TOP', 'BOTTOM']);

export const danmakuSchema = z.object({
  id: cuidSchema,
  userId: cuidSchema.nullable(),
  episodeIndex: z.number().int().positive(),
  time: z.number().nonnegative(),
  text: z.string(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  mode: danmakuModeSchema,
  fontSize: z.number().int().positive(),
  createdAt: z.coerce.date(),
});

export const listDanmakusRequestSchema = z.object({
  ep: z.coerce.number().int().positive(),
  from: z.coerce.number().nonnegative().default(0),
  to: z.coerce.number().positive().optional(),
  limit: z.coerce.number().int().min(1).max(2000).default(500),
});

export const listDanmakusResponseSchema = z.object({
  items: z.array(danmakuSchema),
});

export const createDanmakuRequestSchema = z.object({
  episodeIndex: z.number().int().positive(),
  time: z.number().nonnegative(),
  text: z.string().trim().min(1).max(100),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default('#FFFFFF'),
  mode: danmakuModeSchema.default('SCROLL'),
  fontSize: z.number().int().min(12).max(36).default(14),
});

export const createDanmakuResponseSchema = z.object({
  danmaku: danmakuSchema,
});
