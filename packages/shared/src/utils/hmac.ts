/**
 * HMAC helpers — used by the Cloudflare Worker proxy (spec §6.3) and any
 * internal RPC between Vercel BFF and the VPS workers.
 *
 * Why constant-time compare: the verifier should not leak timing information
 * about how many leading bytes matched.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface HmacSignArgs {
  /** Secret key (env-injected, never logged). */
  secret: string;
  /** Canonical string to sign. Caller controls the format (URL + ts + sid …). */
  payload: string;
  /** Output encoding. Default `hex`. */
  encoding?: 'hex' | 'base64url';
}

export function hmacSign({ secret, payload, encoding = 'hex' }: HmacSignArgs): string {
  return createHmac('sha256', secret).update(payload, 'utf8').digest(encoding);
}

export function hmacVerify(args: HmacSignArgs & { signature: string }): boolean {
  const expected = hmacSign(args);
  if (expected.length !== args.signature.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(args.signature));
  } catch {
    return false;
  }
}

/**
 * Build a canonical payload for the m3u8/ts proxy token.
 *
 * Format: `${url}\n${expiresAt}\n${sessionId}` (LF-separated; LF can never appear
 * in any of those values, making the format unambiguous).
 *
 * `expiresAt` is a Unix epoch in seconds. The Worker rejects requests where
 * `now > expiresAt`. `sessionId` ties the token to a specific browser session
 * so cross-session reuse is impossible.
 */
export function buildProxyTokenPayload(args: {
  url: string;
  expiresAt: number;
  sessionId: string;
}): string {
  return `${args.url}\n${args.expiresAt}\n${args.sessionId}`;
}
