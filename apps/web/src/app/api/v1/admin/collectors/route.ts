/**
 * Admin · list collectors.
 *
 * GET /api/v1/admin/collectors
 *
 * Spec: docs/05-collector-integration.md §6.2 + docs/03-spec.md §4.2.
 *
 * RBAC: requires `collect:read`.
 * Read-only — no AuditLog row written (audit is for writes per spec §4.2).
 */
import { collectorRepository } from '@nebula/db';
import { NextResponse } from 'next/server';

import { getCollectQueue } from '@/server/queue';
import { handleApi, requireAdmin } from '@/server/rbac-guard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handleApi(async () => {
    await requireAdmin(req, 'collect:read');

    const [list, queue] = await Promise.all([
      collectorRepository.list({ pageSize: 100 }),
      getCollectQueue().getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
    ]);

    return NextResponse.json({
      collectors: list.items.map((c) => ({
        id: c.id,
        name: c.name,
        apiUrl: c.apiUrl,
        protocol: c.protocol,
        weight: c.weight,
        enabled: c.enabled,
        proxyMode: c.proxyMode,
        successRate: c.successRate,
        totalCount: c.totalCount,
        lastRunAt: c.lastRunAt,
        lastError: c.lastError,
        cooledUntil: c.cooledUntil,
        status: deriveStatus(c.successRate, c.cooledUntil, c.enabled),
      })),
      queue,
    });
  });
}

function deriveStatus(
  successRate: number,
  cooledUntil: Date | null,
  enabled: boolean,
): 'cooled' | 'unhealthy' | 'healthy' | 'disabled' {
  if (!enabled) return 'disabled';
  if (cooledUntil && cooledUntil > new Date()) return 'cooled';
  if (successRate < 0.9) return 'unhealthy';
  return 'healthy';
}
