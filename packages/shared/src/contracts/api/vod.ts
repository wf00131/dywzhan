/**
 * Vod / list / search API contracts (spec §9.1).
 *
 * Endpoints:
 *   GET /api/v1/vod/[slug]               → VodDetail
 *   GET /api/v1/vod/[slug]/sources       → VodSource[]
 *   GET /api/v1/vod/[slug]/episodes?src= → VodEpisode[]
 *   GET /api/v1/list?type&region&year&sort&page → PaginatedResult<VodCard>
 *   GET /api/v1/search?q&type&page       → PaginatedResult<VodCard>
 */
import { z } from 'zod';

import { cuidSchema, offsetPaginationSchema, paginatedResultSchema, slugSchema } from './common.js';

export const vodTypeSchema = z.enum(['MOVIE', 'SERIES', 'ANIME', 'VARIETY', 'DOC', 'SHORT']);
export const vodStatusSchema = z.enum(['ONGOING', 'FINISHED', 'UPCOMING']);

/** VodCard — used by lists, search, related. */
export const vodCardSchema = z.object({
  id: cuidSchema,
  slug: slugSchema,
  title: z.string(),
  titleAlt: z.string().nullable(),
  year: z.number().int().nullable(),
  region: z.string().nullable(),
  rating: z.number().min(0).max(10).nullable(),
  type: vodTypeSchema,
  status: vodStatusSchema,
  poster: z.string().nullable(),
  hot: z.number(),
});
export type VodCard = z.infer<typeof vodCardSchema>;

/** VodDetail — used by detail page. */
export const vodDetailSchema = vodCardSchema.extend({
  backdrop: z.string().nullable(),
  trailer: z.string().nullable(),
  intro: z.string().nullable(),
  director: z.string().nullable(),
  cast: z.string().nullable(),
  duration: z.number().int().nullable(),
  language: z.string().nullable(),
  releaseDate: z.coerce.date().nullable(),
  ratingCount: z.number().int().nonnegative(),
  categories: z.array(z.object({ id: cuidSchema, slug: slugSchema, name: z.string() })),
  tags: z.array(z.object({ id: cuidSchema, slug: slugSchema, name: z.string() })),
});
export type VodDetail = z.infer<typeof vodDetailSchema>;

/** VodSource (line). */
export const vodSourceSchema = z.object({
  id: cuidSchema,
  collectorId: cuidSchema,
  collectorName: z.string(),
  qualityTag: z.string().nullable(),
  priority: z.number().int(),
  health: z.number().int().min(0).max(100),
  episodeCount: z.number().int().nonnegative(),
});

/** VodEpisode (single). */
export const vodEpisodeSchema = z.object({
  id: cuidSchema,
  index: z.number().int().positive(),
  title: z.string().nullable(),
  needParse: z.boolean(),
  duration: z.number().int().nullable(),
});

// ----- list -----

export const listVodSortSchema = z
  .enum(['createdAt', 'hot', 'rating', 'releaseDate', 'updatedAt'])
  .default('createdAt');

export const listVodRequestSchema = offsetPaginationSchema.extend({
  type: vodTypeSchema.optional(),
  region: z.string().optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  sort: listVodSortSchema,
});
export const listVodResponseSchema = paginatedResultSchema(vodCardSchema);

// ----- search -----

export const searchVodRequestSchema = offsetPaginationSchema.extend({
  q: z.string().trim().min(1).max(100),
  type: vodTypeSchema.optional(),
});
export const searchVodResponseSchema = paginatedResultSchema(vodCardSchema);
