/**
 * Common Zod primitives shared across all API contracts.
 *
 * Why one file: the BFF and the client both depend on these; pulling them in
 * via different module paths would risk Zod version drift if we ever fork.
 */
import { z } from 'zod';

/** cuid() — 24-26 chars of [a-z0-9]. Used for all primary keys. */
export const cuidSchema = z
  .string()
  .min(20)
  .max(32)
  .regex(/^[a-z0-9]+$/, 'must be a cuid');

/** SEO slug. Lowercase letters, digits, dashes; 1-128 chars. */
export const slugSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be a slug');

/** Email — relaxed regex; the auth flow does the actual deliverability check. */
export const emailSchema = z.string().email().toLowerCase().max(254);

/** Offset pagination — used by admin lists. */
export const offsetPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Cursor pagination — used by infinite-scroll feeds (comments, danmaku, feed). */
export const cursorPaginationSchema = z.object({
  cursor: z.string().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Sort direction. */
export const sortDirSchema = z.enum(['asc', 'desc']).default('desc');

/** Standard error envelope returned by the BFF. */
export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  meta: z.record(z.unknown()).optional(),
});

/** Wrap a schema as a paginated result. */
export function paginatedResultSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    hasMore: z.boolean(),
    nextCursor: z.string().optional(),
  });
}

export type ApiError = z.infer<typeof apiErrorSchema>;
