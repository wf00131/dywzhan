/**
 * Admin RSC layout — auth + role gate for every /admin/* route.
 *
 * Spec: docs/03-spec.md §4 / §4.2.
 *
 * Behavior:
 *   - Unauthenticated visitors → 302 to /login?next=<current path>.
 *   - Authenticated but role=user → 302 to / (no admin surface for end users).
 *   - Banned / soft-deleted → handled inside auth() via getSession rules; we
 *     just treat null as "go login again".
 *
 * Permission-level gating (e.g. `collect:run`) lives at the individual page /
 * API level via `requirePermission(...)`. This layout is the coarse-grained
 * door check only.
 */
import { auth, isAdminRole } from '@nebula/auth';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user) {
    const next = headers().get('x-pathname') ?? '/admin';
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  if (!isAdminRole(session.user.roleId)) {
    redirect('/');
  }

  return <div className="admin-shell">{children}</div>;
}
