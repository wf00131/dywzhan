/**
 * Server-side helper: append a row to AuditLog.
 *
 * Spec: docs/03-spec.md §4.2 — "所有写操作必写 AuditLog（actor / action /
 * target / detail / ip / ua）".
 *
 * Usage at API routes:
 *
 *   const ctx = await requireAdmin(req, 'collect:run');
 *   // ... perform write ...
 *   await audit(ctx, {
 *     action: 'collect.run',
 *     target: collectorId,
 *     detail: { type, hours, jobId },
 *   });
 *
 * Failure handling: AuditLog writes never block the user-facing request.
 * A logged-and-dropped error is preferable to losing the response payload —
 * audit completeness is a defense-in-depth concern, not a correctness one.
 */
import { prisma } from '@nebula/db';

import type { AdminContext } from './rbac-guard.js';

export interface AuditInput {
  action: string;
  target?: string | null;
  detail?: Record<string, unknown> | null;
}

export async function audit(ctx: AdminContext, input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: ctx.userId,
        action: input.action,
        ...(input.target !== undefined && input.target !== null && { target: input.target }),
        ...(input.detail !== undefined &&
          input.detail !== null && { detail: input.detail as object }),
        ...(ctx.ip && { ip: ctx.ip }),
        ...(ctx.userAgent && { userAgent: ctx.userAgent }),
      },
    });
  } catch (err) {
    // Don't surface to the client; log to stderr for ops follow-up.
    // eslint-disable-next-line no-console
    console.error('[audit] failed to write log', err, { input });
  }
}
