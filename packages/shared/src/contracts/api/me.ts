/**
 * /api/v1/me/* — user-center reads & writes (spec §3.4).
 */
import { z } from 'zod';

import { vodCardSchema } from './vod.js';
import { cuidSchema, paginatedResultSchema, slugSchema } from './common.js';

export const watchHistoryItemSchema = z.object({
  vod: vodCardSchema,
  episodeIndex: z.number().int().positive(),
  position: z.number().int().nonnegative(),
  duration: z.number().int().positive(),
  finished: z.boolean(),
  watchedAt: z.coerce.date(),
});
export const listWatchHistoryResponseSchema = paginatedResultSchema(watchHistoryItemSchema);

export const favoriteItemSchema = z.object({
  vod: vodCardSchema,
  createdAt: z.coerce.date(),
});
export const listFavoritesResponseSchema = paginatedResultSchema(favoriteItemSchema);

export const ratingItemSchema = z.object({
  vod: vodCardSchema,
  score: z.number().int().min(1).max(10),
  comment: z.string().nullable(),
  createdAt: z.coerce.date(),
});
export const listRatingsResponseSchema = paginatedResultSchema(ratingItemSchema);

export const playlistSummarySchema = z.object({
  id: cuidSchema,
  slug: slugSchema,
  title: z.string(),
  cover: z.string().nullable(),
  description: z.string().nullable(),
  isPublic: z.boolean(),
  itemCount: z.number().int().nonnegative(),
  followers: z.number().int().nonnegative(),
  hot: z.number(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export const listPlaylistsResponseSchema = paginatedResultSchema(playlistSummarySchema);

export const updateProfileRequestSchema = z.object({
  name: z.string().trim().max(40).optional(),
  avatar: z.string().url().optional(),
  bio: z.string().trim().max(500).optional(),
});

export const followRequestSchema = z.object({ userId: cuidSchema });

export const watchStatsResponseSchema = z.object({
  totalSeconds: z.number().int().nonnegative(),
  uniqueVodCount: z.number().int().nonnegative(),
  byGenre: z.array(
    z.object({
      slug: slugSchema,
      name: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
  /** [{ date: 'YYYY-MM-DD', count: n }] for the last 365 days. */
  heatmap: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      count: z.number().int().nonnegative(),
    }),
  ),
});
