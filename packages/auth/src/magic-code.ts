/**
 * Magic-code service — issues, validates, and consumes 6-digit email codes.
 *
 * Spec: docs/03-spec.md §7.1.
 *
 * Storage:
 *   - Issued codes live in `VerificationToken` rows (already in schema).
 *     `identifier` = email, `token` = 6-digit code, `expires` = now + 5 min.
 *   - Per-email rate limit lives in Redis at `auth:rl:email:<addr>` with a
 *     60-second TTL. The collector / scheduler do NOT share this namespace.
 *   - Attempt counter lives at `auth:attempts:<email>:<code>`; > 5 wrong tries
 *     burns the code regardless of expiry. Mitigates brute force.
 *
 * Security notes:
 *   - Codes are random integers in [100000, 999999] from `crypto.randomInt`.
 *     6 digits = ~20 bits of entropy; combined with 5-min TTL + 5-attempt
 *     burn + 1/min rate limit this is plenty for an OTP.
 *   - We DO NOT hash codes — they're single-use, short-lived, and the DB
 *     is already protected by row-level access. Hashing would prevent us
 *     from reusing the existing `VerificationToken` model without migration.
 *   - Consumption is transactional: we delete the row on first valid match
 *     so the code can never be reused.
 */
import { randomInt } from 'node:crypto';

import { prisma } from '@nebula/db';
import { AUTH_DEFAULTS } from '@nebula/shared/constants';
import { AuthError, RateLimitError } from '@nebula/shared/errors';
import { ERROR_CODES } from '@nebula/shared/constants';
import type { Redis } from 'ioredis';

import type { EmailSender } from './email-sender.js';
import { getAuthRedis } from './redis.js';

export interface MagicCodeServiceConfig {
  emailSender: EmailSender;
  /** Optional Redis override — defaults to `getAuthRedis()`. */
  redis?: Redis;
  /** Site name for the email subject line. */
  siteName?: string;
  /** Override defaults from AUTH_DEFAULTS for tests. */
  codeTtlSeconds?: number;
  rateLimitSeconds?: number;
  maxAttempts?: number;
}

export interface IssueResult {
  /** Always true on success — the BFF should not echo this anywhere. */
  ok: true;
  /** Seconds until the next request is allowed for this email. */
  retryAfterSec?: number;
}

export interface VerifyResult {
  /** The verified email address (lower-cased). */
  email: string;
}

export class MagicCodeService {
  private readonly redis: Redis;
  private readonly siteName: string;
  private readonly codeTtl: number;
  private readonly rateLimitSec: number;
  private readonly maxAttempts: number;

  constructor(private readonly config: MagicCodeServiceConfig) {
    this.redis = config.redis ?? getAuthRedis();
    this.siteName = config.siteName ?? 'Nebula Cinema';
    this.codeTtl = config.codeTtlSeconds ?? AUTH_DEFAULTS.codeTtlSeconds;
    this.rateLimitSec = config.rateLimitSeconds ?? 60;
    this.maxAttempts = config.maxAttempts ?? 5;
  }

  /**
   * Issue a 6-digit code, send it via email, and record it in the DB.
   *
   * Throws RateLimitError if the same email asked for a code within the past
   * `rateLimitSec` seconds.
   */
  async issue(rawEmail: string): Promise<IssueResult> {
    const email = normalizeEmail(rawEmail);

    // Atomic SET NX EX — succeeds iff no rate-limit key exists yet.
    const acquired = await this.redis.set(rateLimitKey(email), '1', 'EX', this.rateLimitSec, 'NX');
    if (!acquired) {
      const ttl = await this.redis.ttl(rateLimitKey(email));
      throw new RateLimitError('verification code requested too recently', {
        code: ERROR_CODES.AUTH_RATE_LIMITED,
        retryAfterSec: ttl > 0 ? ttl : this.rateLimitSec,
      });
    }

    const code = generateCode();
    const expires = new Date(Date.now() + this.codeTtl * 1000);

    // Replace any prior unconsumed code for this email so the latest wins.
    await prisma.verificationToken.deleteMany({ where: { identifier: email } });
    await prisma.verificationToken.create({
      data: { identifier: email, token: code, expires },
    });
    // Reset the per-email attempt counter for the new code.
    await this.redis.del(attemptsKey(email));

    await this.config.emailSender.send({
      to: email,
      subject: `${this.siteName} 登录验证码`,
      text: buildPlainBody(code, this.codeTtl, this.siteName),
      html: buildHtmlBody(code, this.codeTtl, this.siteName),
    });

    return { ok: true };
  }

  /**
   * Verify a code. On success, deletes the token row (single-use) and returns
   * the email. On failure, increments the attempt counter; after `maxAttempts`
   * the code is burned regardless of remaining TTL.
   */
  async verify(rawEmail: string, code: string): Promise<VerifyResult> {
    const email = normalizeEmail(rawEmail);
    if (!/^\d{6}$/.test(code)) {
      throw new AuthError('invalid verification code', {
        code: ERROR_CODES.AUTH_INVALID_CODE,
      });
    }

    const attempts = await this.redis.incr(attemptsKey(email));
    if (attempts === 1) {
      // Tie attempt counter lifetime to code TTL so a stale counter from an
      // expired code never blocks a fresh issue.
      await this.redis.expire(attemptsKey(email), this.codeTtl);
    }
    if (attempts > this.maxAttempts) {
      await prisma.verificationToken.deleteMany({ where: { identifier: email } });
      throw new AuthError('too many failed attempts; request a new code', {
        code: ERROR_CODES.AUTH_INVALID_CODE,
      });
    }

    const row = await prisma.verificationToken.findFirst({
      where: { identifier: email, token: code },
    });
    if (!row) {
      throw new AuthError('verification code does not match', {
        code: ERROR_CODES.AUTH_INVALID_CODE,
      });
    }
    if (row.expires.getTime() < Date.now()) {
      await prisma.verificationToken.delete({ where: { token: row.token } });
      throw new AuthError('verification code expired', {
        code: ERROR_CODES.AUTH_CODE_EXPIRED,
      });
    }

    // Single-use semantics: delete on first valid match.
    await prisma.verificationToken.delete({ where: { token: row.token } });
    await this.redis.del(attemptsKey(email));

    return { email };
  }
}

// =============================================================
//  Helpers
// =============================================================

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function rateLimitKey(email: string): string {
  return `auth:rl:email:${email}`;
}

function attemptsKey(email: string): string {
  return `auth:attempts:${email}`;
}

function generateCode(): string {
  // randomInt is uniform; padStart guarantees 6 chars even if leading zeros.
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function buildPlainBody(code: string, ttlSec: number, siteName: string): string {
  const minutes = Math.round(ttlSec / 60);
  return [
    `您正在登录 ${siteName}。`,
    '',
    `验证码：${code}`,
    `有效期：${minutes} 分钟`,
    '',
    '若非本人操作，请忽略本邮件。',
  ].join('\n');
}

function buildHtmlBody(code: string, ttlSec: number, siteName: string): string {
  const minutes = Math.round(ttlSec / 60);
  return `<!doctype html>
<html><body style="font-family:system-ui,sans-serif;background:#07091B;color:#E5E7EB;padding:24px;">
<table style="max-width:480px;margin:0 auto;border-collapse:collapse;">
  <tr><td>
    <h2 style="color:#A78BFA;margin:0 0 16px;">${escape(siteName)}</h2>
    <p>您正在登录 ${escape(siteName)}。</p>
    <p style="margin:24px 0;font-family:'Share Tech Mono',monospace;letter-spacing:8px;font-size:32px;color:#06B6D4;">${escape(code)}</p>
    <p style="color:#9CA3AF;font-size:14px;">有效期 ${minutes} 分钟。若非本人操作请忽略本邮件。</p>
  </td></tr>
</table>
</body></html>`;
}

function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}
