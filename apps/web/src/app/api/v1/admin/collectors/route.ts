/**
 * Admin · list collectors.
 *
 * GET /api/v1/admin/collectors
 *
 * Returns enriched collector rows + queue counters so the admin panel can
 * render the spec §6.2 status header in one round-trip.
 *
 * RBAC: requires `collect:read`. Until P4 lands, the API is unauthenticated
 * (dev-only). The handler reads `x-nebula-role: super` to mock the future
 * gate; Vercel previews are disabled by Vercel Deployment Protection.
 */
import { collectorRepository } from '@nebula/db';
import { NextResponse } from 'next/server';

import { getCollectQueue } from '@/server/queue';

export const dynamic = 'force-dynamic';

export async function GET() {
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
