/**
 * POST /api/v1/auth/signout
 *
 * Spec: docs/03-spec.md §7.1.
 *
 * Clears the NextAuth session cookie. Safe to call when not signed in
 * (NextAuth's signOut just no-ops in that case).
 *
 * NOTE: NextAuth's `/api/auth/signout` already exists at the standard path.
 * We expose this aliased version so the `/api/v1/*` namespace is consistent
 * for client SDKs and mobile clients.
 */
import { signOut } from '@nebula/auth';
import { signoutResponseSchema } from '@nebula/shared/contracts';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(): Promise<NextResponse> {
  await signOut({ redirect: false });
  return NextResponse.json(signoutResponseSchema.parse({ success: true }));
}
