/**
 * Admin route guards — auth + RBAC + request-context extraction in one call.
 *
 * Spec: docs/03-spec.md §4.2.
 *
 * Pattern:
 *
 *   export async function POST(req: Request, { params }: ...) {
 *     return handleApi(async () => {
 *       const ctx = await requireAdmin(req, 'collect:run');
 *       // ...validate input + perform write...
 *       await audit(ctx, { action: 'collect.run', target: params.id, detail: ... });
 *       return NextResponse.json({ ok: true });
 *     });
 *   }
 *
 * The helpers throw NebulaError subclasses; `handleApi` unwraps those into
 * HTTP responses with the canonical error envelope.
 */
import { auth, hasPermission } from '@nebula/auth';
import { ERROR_CODES } from '@nebula/shared/constants';
import { AuthError, NebulaError, PermissionError } from '@nebula/shared/errors';
import { NextResponse } from 'next/server';

export interface AdminContext {
  userId: string;
  email: string;
  roleId: string;
  permissions: string[];
  ip: string | null;
  userAgent: string | null;
}

/**
 * Resolve the current session, assert it's authenticated, and assert the
 * required permission. Extracts ip / UA from the incoming request so the
 * caller's `audit(...)` writes get full context.
 */
export async function requireAdmin(req: Request, permission: string): Promise<AdminContext> {
  const session = await auth();
  if (!session?.user) {
    throw new AuthError('authentication required', { code: ERROR_CODES.AUTH_REQUIRED });
  }
  if (!hasPermission(session, permission)) {
    throw new PermissionError(`missing permission: ${permission}`, {
      code: ERROR_CODES.PERMISSION_DENIED,
      meta: { required: permission },
    });
  }
  return {
    userId: session.user.id,
    email: session.user.email,
    roleId: session.user.roleId,
    permissions: session.user.permissions,
    ip: extractIp(req),
    userAgent: req.headers.get('user-agent'),
  };
}

/**
 * Wrap a route handler so any thrown NebulaError converts to the canonical
 * error envelope. Unexpected errors are logged and surfaced as 500.
 */
export async function handleApi<T>(fn: () => Promise<NextResponse<T>>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof NebulaError) {
      const headersInit: HeadersInit = {};
      if (err.httpStatus === 429 && typeof err.meta.retryAfterSec === 'number') {
        headersInit['Retry-After'] = String(err.meta.retryAfterSec);
      }
      return NextResponse.json(
        { error: err.toJSON() },
        { status: err.httpStatus, headers: headersInit },
      );
    }
    // eslint-disable-next-line no-console
    console.error('[api] unexpected error', err);
    return NextResponse.json(
      { error: { code: 'SYSTEM.INTERNAL', message: 'internal server error' } },
      { status: 500 },
    );
  }
}

function extractIp(req: Request): string | null {
  // Vercel + Cloudflare both forward via x-forwarded-for; take the first hop.
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip');
}
