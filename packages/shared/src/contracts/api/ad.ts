/**
 * Ad serving + impression API contracts (spec §8.1).
 *
 * Endpoints:
 *   GET  /api/v1/ads/[slot]?vodId&device → { creative } | { creative: null }
 *   POST /api/v1/ads/impression          { creativeId, event, vodId? }
 */
import { z } from 'zod';

import { cuidSchema } from './common.js';

export const adSlotIdSchema = z.enum([
  'home_banner',
  'list_inline',
  'detail_aside',
  'player_preroll',
  'player_pause',
  'player_corner',
]);

export const adTypeSchema = z.enum(['IMAGE', 'HTML', 'VIDEO', 'SCRIPT', 'ADSENSE']);

export const adCreativeSchema = z.object({
  id: cuidSchema,
  slotId: adSlotIdSchema,
  type: adTypeSchema,
  content: z.string(),
  link: z.string().url().nullable(),
  altText: z.string().nullable(),
});
export type AdCreative = z.infer<typeof adCreativeSchema>;

export const pickAdRequestSchema = z.object({
  vodId: cuidSchema.optional(),
  device: z.enum(['DESKTOP', 'MOBILE', 'TABLET']).optional(),
});

export const pickAdResponseSchema = z.object({
  creative: adCreativeSchema.nullable(),
});

export const adEventSchema = z.enum(['VIEW', 'CLICK', 'SKIP', 'COMPLETE']);

export const recordImpressionRequestSchema = z.object({
  creativeId: cuidSchema,
  event: adEventSchema,
  vodId: cuidSchema.optional(),
});

export const recordImpressionResponseSchema = z.object({ success: z.literal(true) });
