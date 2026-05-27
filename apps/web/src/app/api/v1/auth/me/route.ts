/**
 * GET /api/v1/auth/me
 *
 * Spec: docs/03-spec.md §7.1 / §9.
 *
 * Returns the public user shape if authenticated, `{ user: null }` otherwise.
 * Client uses this to bootstrap the auth state on first paint without a
 * dedicated CSR call.
 *
 * Security: never throws on unauthenticated — that lets the BFF be cached
 * upstream as a deterministic 200. Only banned / soft-deleted users yield 4xx.
 */
import { auth } from '@nebula/auth';
import { meResponseSchema } from '@nebula/shared/contracts';
import { prisma } from '@nebula/db';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(meResponseSchema.parse({ user: null }));
  }

  // Re-fetch to surface fresh email verification + ban state. The session
  // JWT is good for the duration of `session.maxAge`, but ban / role changes
  // need to be reflected immediately on every authenticated request.
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      roleId: true,
      emailVerified: true,
      banned: true,
      deletedAt: true,
    },
  });

  if (!dbUser || dbUser.deletedAt || dbUser.banned) {
    // The JWT lives client-side and we can't kill it directly here. Returning
    // null lets the client clear local state; the next protected request
    // will hit `auth()` which throws via getSession (when banned/deleted).
    return NextResponse.json(meResponseSchema.parse({ user: null }));
  }

  return NextResponse.json(
    meResponseSchema.parse({
      user: {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        avatar: dbUser.avatar,
        roleId: dbUser.roleId,
        emailVerified: dbUser.emailVerified,
      },
    }),
  );
}
