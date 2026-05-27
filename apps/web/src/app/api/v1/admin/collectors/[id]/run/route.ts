/**
 * Admin · trigger a collect job.
 *
 * POST /api/v1/admin/collectors/[id]/run
 *
 * Body: { type, hours?, sourceTypeId? }
 *
 * Creates a `CollectJob` row + enqueues a BullMQ job; returns `{ jobId }`
 * immediately (the BFF must NEVER block on long-running collection — that's
 * what the VPS workers are for).
 *
 * Spec: docs/05-collector-integration.md §0.2.
 * RBAC: requires `collect:run` (P4).
 */
import { collectorRepository, prisma } from '@nebula/db';
import { adminRunCollectorRequestSchema } from '@nebula/shared/contracts';
import { NextResponse } from 'next/server';

import { getCollectQueue, type CollectJobData } from '@/server/queue';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const collector = await collectorRepository.byId(params.id);
  if (!collector) {
    return NextResponse.json({ error: { code: 'COLLECTOR.NOT_FOUND' } }, { status: 404 });
  }
  if (!collector.enabled) {
    return NextResponse.json({ error: { code: 'COLLECTOR.DISABLED' } }, { status: 409 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: { code: 'SYSTEM.VALIDATION_FAILED' } }, { status: 400 });
  }

  const parsed = adminRunCollectorRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'SYSTEM.VALIDATION_FAILED', detail: parsed.error.flatten() } },
      { status: 400 },
    );
  }
  const { type, hours, sourceTypeId } = parsed.data;

  const param: CollectJobData['param'] = {};
  if (hours !== undefined) param.hours = hours;
  if (sourceTypeId !== undefined) param.sourceTypeId = sourceTypeId;

  const hasParam = Object.keys(param).length > 0;

  const job = await prisma.collectJob.create({
    data: {
      collectorId: collector.id,
      type,
      status: 'PENDING',
      ...(hasParam && { param: param as object }),
    },
  });

  const data: CollectJobData = {
    jobId: job.id,
    collectorId: collector.id,
    type,
    ...(hasParam && { param }),
  };

  await getCollectQueue().add(type.toLowerCase(), data);

  return NextResponse.json({ jobId: job.id });
}
