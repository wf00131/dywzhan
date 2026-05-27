/**
 * POST /api/v1/auth/email/verify
 *
 * Spec: docs/03-spec.md §7.1.
 *
 * Calls NextAuth's `signIn('magic-code', ...)` with redirect=false. NextAuth's
 * Credentials provider runs MagicCodeService.verify under the hood, then
 * upserts the User row + signs a JWT session cookie via Set-Cookie response
 * headers.
 *
 * On success, we additionally fetch the resolved session and echo a clean
 * PublicUser shape (matches `emailVerifyResponseSchema`) so the client can
 * reflect the new identity without an extra round-trip.
 */
import { auth, signIn } from '@nebula/auth';
import { emailVerifyRequestSchema, emailVerifyResponseSchema } from '@nebula/shared/contracts';
import { prisma } from '@nebula/db';
import { ERROR_CODES } from '@nebula/shared/constants';
import { NebulaError } from '@nebula/shared/errors';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return invalid();
  }
  const parsed = emailVerifyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'SYSTEM.VALIDATION_FAILED', detail: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  try {
    // signIn with redirect:false returns void on success (NextAuth handles
    // Set-Cookie via the request's response context). Throws AuthError /
    // CredentialsSignin on bad code.
    await signIn('magic-code', {
      email: parsed.data.email,
      code: parsed.data.code,
      redirect: false,
    });
  } catch (err) {
    if (err instanceof NebulaError) {
      return NextResponse.json({ error: err.toJSON() }, { status: err.httpStatus });
    }
    // NextAuth wraps authorize() rejections as `CredentialsSignin`. We map
    // them all to a generic invalid-code response — matching MagicCodeService's
    // own AuthError surface so clients see one error code regardless of which
    // layer rejected.
    return NextResponse.json(
      { error: { code: ERROR_CODES.AUTH_INVALID_CODE, message: 'invalid or expired code' } },
      { status: 401 },
    );
  }

  // Re-read the freshly-set session so we can return the public user shape.
  const session = await auth();
  if (!session?.user) {
    // Should not happen — signIn just succeeded — but treat as upstream issue.
    return NextResponse.json(
      { error: { code: 'SYSTEM.INTERNAL', message: 'session not established' } },
      { status: 500 },
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      roleId: true,
      emailVerified: true,
    },
  });
  if (!dbUser) {
    return NextResponse.json(
      { error: { code: 'SYSTEM.INTERNAL', message: 'user disappeared post-signin' } },
      { status: 500 },
    );
  }

  return NextResponse.json(
    emailVerifyResponseSchema.parse({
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

function invalid(): NextResponse {
  return NextResponse.json(
    { error: { code: 'SYSTEM.VALIDATION_FAILED', message: 'expected JSON body' } },
    { status: 400 },
  );
}
