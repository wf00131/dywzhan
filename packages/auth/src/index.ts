/**
 * @nebula/auth — public surface.
 *
 * Spec: docs/03-spec.md §7.1, §4.2.
 *
 * Architecture (per spec §7.1):
 *   - NextAuth.js v5 owns: cookie session (JWT), CSRF, sign-in/out flow,
 *     PrismaAdapter for User/Account/VerificationToken tables, OAuth
 *     extension points.
 *   - We own (the "自建 Magic Code 流" half): MagicCodeService that issues +
 *     verifies 6-digit codes; EmailSender abstraction with ConsoleEmailSender
 *     for dev.
 *
 * Consumers:
 *   - apps/web `/api/auth/[...nextauth]/route.ts` → re-export `handlers.GET/POST`
 *   - apps/web `/api/v1/auth/email/request/route.ts` → call `getMagicCodeService().issue`
 *   - apps/web `/api/v1/auth/email/verify/route.ts` → call `signIn('magic-code', ...)`
 *   - apps/web `/api/v1/auth/me/route.ts` + admin pages → call `auth()`
 *   - apps/web admin routes → `requirePermission(session, 'vod:edit')`
 */

export * from './magic-code.js';
export * from './email-sender.js';
export * from './rbac.js';
export {
  auth,
  authConfig,
  getMagicCodeService,
  handlers,
  setEmailSender,
  signIn,
  signOut,
} from './auth.js';
