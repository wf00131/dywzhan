/**
 * Play / parse / proxy API contracts (spec §6.2 + §6.3).
 *
 * Endpoints:
 *   POST /api/v1/parse           { url }                       → { type, url } | error
 *   POST /api/v1/proxy/sign      { url }                       → { url, expiresAt }
 *   PUT  /api/v1/play/progress   { vodId, ep, sourceId, position, duration, finished }
 */
import { z } from 'zod';

import { cuidSchema } from './common.js';

// ----- parse -----

export const parseRequestSchema = z.object({
  url: z.string().url(),
});

export const parseResultTypeSchema = z.enum(['m3u8', 'mp4', 'iframe']);

export const parseResponseSchema = z.object({
  type: parseResultTypeSchema,
  url: z.string().url(),
  /** Endpoint id that succeeded — for client-side telemetry. */
  endpointId: cuidSchema.optional(),
});
export type ParseResponse = z.infer<typeof parseResponseSchema>;

// ----- proxy sign -----

export const proxySignRequestSchema = z.object({
  url: z.string().url(),
});

export const proxySignResponseSchema = z.object({
  /** Worker URL with embedded HMAC token + payload. */
  url: z.string().url(),
  /** Unix epoch seconds when the token stops being valid. */
  expiresAt: z.number().int().positive(),
});

// ----- progress -----

export const playProgressRequestSchema = z.object({
  vodId: cuidSchema,
  episodeIndex: z.number().int().positive(),
  sourceId: cuidSchema.optional(),
  position: z.number().int().nonnegative(),
  duration: z.number().int().positive(),
  finished: z.boolean().default(false),
});

export const playProgressResponseSchema = z.object({ success: z.literal(true) });
