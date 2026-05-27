/**
 * Realtime token issuance (spec §8.4).
 *
 * The realtime WS server uses a short-lived JWT (5 min) issued by the BFF.
 * This is INDEPENDENT of the proxy HMAC token (spec §6.3) — see spec §8.4.
 *
 * Endpoint:
 *   POST /api/v1/realtime/token  { vodId, episodeIndex } → { token, expiresAt }
 */
import { z } from 'zod';

import { cuidSchema } from './common.js';

export const realtimeTokenRequestSchema = z.object({
  vodId: cuidSchema,
  episodeIndex: z.number().int().positive(),
});

export const realtimeTokenResponseSchema = z.object({
  token: z.string().min(20),
  /** Unix epoch seconds. */
  expiresAt: z.number().int().positive(),
  /** WS URL the client should connect to (BFF picks a server-side default). */
  wsUrl: z.string().url(),
});
