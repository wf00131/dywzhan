/**
 * Admin · trigger a collect job.
 *
 * POST /api/v1/admin/collectors/[id]/run
 *
 * Body: { type, hours?, sourceTypeId? }
 *
 * Spec: docs/05-collector-integration.md §0.2 + docs/03-spec.md §4.2.
 *
 * Creates a `CollectJob` row + enqueues a BullMQ job; returns `{ jobId }`
 * immediately (the BFF must NEVER block on long-running collection — that's
 * what the VPS workers are for).
 *
 * RBAC: requires `collect:run`.
 * AuditLog: action=`collect.run`, target=collectorId, detail={type, hours, sourceTypeId, jobId}.
 */
import { collectorRepository, prisma } from '@nebula/db';
import { adminRunCollectorRequestSchema } from '@nebula/shared/contracts';
import { ConflictError, NotFoundError, ValidationError } from '@nebula/shared/errors';
import { NextResponse } from 'next/server';

import { audit } from '@/server/audit';
import { getCollectQueue, type CollectJobData } from '@/server/queue';
import { handleApi, requireAdmin } from '@/server/rbac-guard';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  return handleApi(async () => {
    const ctx = await requireAdmin(req, 'collect:run');

    const collector = await collectorRepository.byId(params.id);
    if (!collector) {
      throw new NotFoundError(`collector ${params.id} not found`);
    }
    if (!collector.enabled) {
      throw new ConflictError('collector is disabled');
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new ValidationError('expected JSON body');
    }

    const parsed = adminRunCollectorRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('invalid run params', {
        meta: { detail: parsed.error.flatten() },
      });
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

    await audit(ctx, {
      action: 'collect.run',
      target: collector.id,
      detail: {
        type,
        ...(hours !== undefined && { hours }),
        ...(sourceTypeId !== undefined && { sourceTypeId }),
        jobId: job.id,
        collectorName: collector.name,
      },
    });

    return NextResponse.json({ jobId: job.id });
  });
}
