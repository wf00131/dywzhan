/**
 * NextAuth.js v5 catch-all handler.
 *
 * Spec: docs/03-spec.md §7.1.
 *
 * Mounts NextAuth's built-in routes:
 *   /api/auth/signin /api/auth/signout /api/auth/session
 *   /api/auth/csrf   /api/auth/callback/* /api/auth/providers
 *
 * Business endpoints (custom magic-code request/verify) live separately at
 * /api/v1/auth/email/* and call into MagicCodeService directly.
 */
import { handlers } from '@nebula/auth';

export const { GET, POST } = handlers;
