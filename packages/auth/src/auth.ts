/**
 * NextAuth.js v5 配置 + 自建 Magic Code 流（spec §7.1）。
 *
 * Strategy:
 *   - JWT session（NextAuth Credentials provider 强制）。Session 表保留但
 *     闲置；User / Account / VerificationToken 由 PrismaAdapter 维护。
 *   - Credentials provider 包装 MagicCodeService.verify：
 *     "邮箱 + 6 位码 → 验证 → upsert User → 签发 JWT"。
 *   - jwt 回调登录时加载 role.permissions 写入 token，session 回调暴露给
 *     客户端，前后台 menu 守卫共用。
 *
 * Provider 预留点：spec §7.1 "预留 packages/auth/providers/ 给后续 OAuth 扩展"。
 *   - 将来加 Google / GitHub / Discord / WeChat / QQ 时，往 providers 数组里
 *     append 即可，PrismaAdapter 会自动维护 Account 表。
 */
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from '@nebula/db';
import NextAuth, { type NextAuthConfig, type NextAuthResult } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

import { ConsoleEmailSender, type EmailSender } from './email-sender.js';
import { MagicCodeService, normalizeEmail } from './magic-code.js';

// ============================================================================
//  Module augmentation — extend NextAuth's Session / JWT with Nebula fields
// ============================================================================

declare module 'next-auth' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface User {
    roleId?: string;
  }

  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      roleId: string;
      permissions: string[];
    };
  }
}

// In NextAuth v5, the JWT type lives in @auth/core/jwt and `next-auth/jwt`
// only re-exports it. Augmentation must therefore target @auth/core/jwt to
// actually extend the resolved type.
declare module '@auth/core/jwt' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface JWT {
    userId?: string;
    roleId?: string;
    permissions?: string[];
  }
}

// ============================================================================
//  Config singleton
// ============================================================================

let cachedSender: EmailSender | undefined;
let cachedMagicCode: MagicCodeService | undefined;

/**
 * Production wires Resend in `apps/web/src/server/email.ts` then calls
 * `setEmailSender(resendSender)`. Until that wires up, dev defaults to
 * console output so the magic code is visible in `pnpm dev` logs.
 */
export function setEmailSender(sender: EmailSender): void {
  cachedSender = sender;
  // Reset MagicCodeService so it picks up the new sender on next access.
  cachedMagicCode = undefined;
}

export function getMagicCodeService(): MagicCodeService {
  if (!cachedMagicCode) {
    cachedMagicCode = new MagicCodeService({
      emailSender: cachedSender ?? new ConsoleEmailSender(),
      siteName: process.env.AUTH_SITE_NAME ?? 'Nebula Cinema',
    });
  }
  return cachedMagicCode;
}

/**
 * NextAuth.js v5 config. Exported separately so middleware (Edge) can import a
 * pruned version if we ever need that. For MVP, the BFF runs Node-only routes.
 */
export const authConfig: NextAuthConfig = {
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
    updateAge: 24 * 60 * 60, // touch JWT iat once / day
  },
  providers: [
    Credentials({
      id: 'magic-code',
      name: 'Email Magic Code',
      credentials: {
        email: { label: '邮箱', type: 'email' },
        code: { label: '6 位验证码', type: 'text' },
      },
      async authorize(raw) {
        const email = typeof raw?.email === 'string' ? normalizeEmail(raw.email) : '';
        const code = typeof raw?.code === 'string' ? raw.code.trim() : '';
        if (!email || !/^\d{6}$/.test(code)) return null;

        // Throws on invalid / expired / too-many-attempts. NextAuth converts
        // the throw into a CredentialsSignin error which the API layer can
        // surface to the client.
        await getMagicCodeService().verify(email, code);

        // Upsert the user. New visitors land with role=user; existing rows
        // refresh emailVerified so the spec's "verified" gate stays accurate.
        const user = await prisma.user.upsert({
          where: { email },
          update: { emailVerified: new Date() },
          create: {
            email,
            emailVerified: new Date(),
            roleId: 'user',
          },
          select: {
            id: true,
            email: true,
            name: true,
            avatar: true,
            roleId: true,
            banned: true,
            deletedAt: true,
          },
        });

        if (user.banned || user.deletedAt) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name ?? null,
          image: user.avatar ?? null,
          roleId: user.roleId,
        };
      },
    }),
    // OAuth providers append here in the future per spec §7.1.
    // ...listOAuthProviders(),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      // First sign-in: persist user-derived claims into the JWT.
      // NextAuth types User.id as `string | undefined`; the Credentials
      // authorize() above always returns a real id, but TS can't see that.
      if (user && user.id) {
        token.userId = user.id;
        const roleId = (user as { roleId?: string }).roleId ?? 'user';
        token.roleId = roleId;
        token.permissions = await loadPermissions(roleId);
      }

      // Periodic refresh: when client triggers `update()` we re-load
      // permissions so role changes take effect within one round-trip.
      if (trigger === 'update' && token.userId && typeof token.roleId === 'string') {
        token.permissions = await loadPermissions(token.roleId);
      }

      return token;
    },
    session({ session, token }) {
      if (session.user && token.userId) {
        session.user.id = token.userId;
        session.user.roleId = token.roleId ?? 'user';
        session.user.permissions = token.permissions ?? [];
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  trustHost: true,
};

// Explicit destructure types pin the imports to NextAuth's published API and
// prevent tsc from referencing pnpm-internal module paths in declaration
// output (TS2742 with `exactOptionalPropertyTypes` + workspace consumers).
const result: NextAuthResult = NextAuth(authConfig);
export const handlers: NextAuthResult['handlers'] = result.handlers;
export const auth: NextAuthResult['auth'] = result.auth;
export const signIn: NextAuthResult['signIn'] = result.signIn;
export const signOut: NextAuthResult['signOut'] = result.signOut;

// ============================================================================
//  Helpers
// ============================================================================

async function loadPermissions(roleId: string): Promise<string[]> {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) return [];
  // Permission's primary key (`id`) IS the canonical code (e.g. `vod:edit`)
  // per the schema design. No mapping needed.
  return role.permissions.map((rp) => rp.permission.id);
}
