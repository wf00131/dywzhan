/**
 * Auth API contracts — magic-code email login (spec §7.1).
 *
 * Endpoints:
 *   POST /api/v1/auth/email/request   { email }            → { success, retryAfterSec? }
 *   POST /api/v1/auth/email/verify    { email, code }      → { sessionToken, user }
 *   POST /api/v1/auth/signout         {}                   → { success }
 *   GET  /api/v1/auth/me              —                    → { user } | 401
 */
import { z } from 'zod';

import { cuidSchema, emailSchema } from './common.js';

/** 6-digit verification code. */
export const verificationCodeSchema = z.string().regex(/^\d{6}$/, 'must be 6 digits');

export const emailRequestRequestSchema = z.object({
  email: emailSchema,
});
export const emailRequestResponseSchema = z.object({
  success: z.literal(true),
  /** Filled when limited; client should disable resend for this many seconds. */
  retryAfterSec: z.number().int().nonnegative().optional(),
});

export const emailVerifyRequestSchema = z.object({
  email: emailSchema,
  code: verificationCodeSchema,
});

/** Public user shape — what the client safely sees. */
export const publicUserSchema = z.object({
  id: cuidSchema,
  email: emailSchema,
  name: z.string().nullable(),
  avatar: z.string().url().nullable(),
  roleId: z.string(),
  emailVerified: z.coerce.date().nullable(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const emailVerifyResponseSchema = z.object({
  user: publicUserSchema,
});

export const meResponseSchema = z.object({
  user: publicUserSchema.nullable(),
});

export const signoutResponseSchema = z.object({ success: z.literal(true) });
