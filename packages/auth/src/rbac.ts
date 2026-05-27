/**
 * RBAC helpers — gate API routes & admin pages by NextAuth session.
 *
 * Spec: docs/03-spec.md §4.2.
 *
 * Helpers throw NebulaError subclasses; the BFF response helper unwraps those
 * into HTTP status codes (401 / 403). Server components catch and redirect.
 *
 * Usage at API routes:
 *
 *   import { auth, requireSession, requirePermission } from '@nebula/auth';
 *   const session = await auth();
 *   requireSession(session);
 *   requirePermission(session, 'collect:run');
 *
 * Usage in admin RSC layout / pages:
 *
 *   const session = await auth();
 *   if (!session) redirect('/login?next=' + pathname);
 *   if (!isAdminRole(session.user.roleId)) redirect('/');
 */
import { ERROR_CODES } from '@nebula/shared/constants';
import { AuthError, PermissionError } from '@nebula/shared/errors';
import type { Session } from 'next-auth';

/**
 * `super` role bypasses every permission check. Matches the seed where the
 * `super` role row already carries every Permission, so this is mostly a
 * fast path / safety net.
 */
const SUPER_ROLE = 'super';

/** Throws AuthError when the visitor is anonymous. */
export function requireSession(session: Session | null): asserts session is Session {
  if (!session?.user) {
    throw new AuthError('authentication required', { code: ERROR_CODES.AUTH_REQUIRED });
  }
}

/** Throws PermissionError when the user lacks `code`. Implies `requireSession`. */
export function requirePermission(
  session: Session | null,
  code: string,
): asserts session is Session {
  requireSession(session);
  if (!hasPermission(session, code)) {
    throw new PermissionError(`missing permission: ${code}`, {
      code: ERROR_CODES.PERMISSION_DENIED,
      meta: { required: code },
    });
  }
}

/** Pure check — returns boolean, never throws. Useful for conditional UI. */
export function hasPermission(session: Session | null, code: string): boolean {
  if (!session?.user) return false;
  if (session.user.roleId === SUPER_ROLE) return true;
  return session.user.permissions.includes(code);
}

/** Pure OR-of-N check. */
export function hasAnyPermission(session: Session | null, codes: string[]): boolean {
  if (!session?.user) return false;
  if (session.user.roleId === SUPER_ROLE) return true;
  return codes.some((c) => session.user.permissions.includes(c));
}

/** Pure check for "is this an admin route?" — any non-user role qualifies. */
export function isAdminRole(roleId: string): boolean {
  return roleId !== 'user';
}
