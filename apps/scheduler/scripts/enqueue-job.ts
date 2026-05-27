/**
 * P5.7 manual job trigger — push a CollectJob into the BullMQ queue without
 * waiting for cron.
 *
 * Spec: docs/05-collector-integration.md §3 (job lifecycle).
 *
 * Usage (from repo root):
 *   pnpm --filter @nebula/scheduler enqueue-job \
 *     --collector hongniu-hnm3u8 \
 *     --type INCREMENTAL_HOUR \
 *     --hours 1
 *
 *   pnpm --filter @nebula/scheduler enqueue-job \
 *     --collector hongniu-hnm3u8 \
 *     --type FULL
 *
 * Side effects:
 *   1. INSERT into CollectJob (status=PENDING) — gives us a stable jobId.
 *   2. Push the job onto `queue:collect` so a running collector worker picks
 *      it up. If no worker is running, the job sits queued (BullMQ).
 *
 * Output: the inserted jobId. Tail it with:
 *   pnpm --filter @nebula/db prisma studio
 *   or watch admin UI /admin/collect/jobs/<jobId>/logs for SSE.
 */
import { prisma } from '@nebula/db';

import { closeQueues, collectQueue, type CollectJobData } from '../src/queues.js';
import { closeRedis } from '../src/redis.js';

type JobType = CollectJobData['type'];

interface Args {
  collectorId: string;
  type: JobType;
  hours?: number;
  sourceTypeId?: string;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (key: string): string | undefined => {
    const idx = argv.indexOf(`--${key}`);
    if (idx === -1) return undefined;
    return argv[idx + 1];
  };

  const collectorId = get('collector');
  const typeRaw = get('type');
  if (!collectorId || !typeRaw) {
    // eslint-disable-next-line no-console
    console.error(
      'usage: enqueue-job --collector <id> --type FULL|INCREMENTAL_HOUR|INCREMENTAL_CATEGORY|MANUAL [--hours N] [--source-type-id X]',
    );
    process.exit(2);
  }

  const valid: JobType[] = ['FULL', 'INCREMENTAL_HOUR', 'INCREMENTAL_CATEGORY', 'MANUAL'];
  if (!valid.includes(typeRaw as JobType)) {
    // eslint-disable-next-line no-console
    console.error(`invalid type: ${typeRaw}; must be one of ${valid.join(', ')}`);
    process.exit(2);
  }

  const out: Args = {
    collectorId,
    type: typeRaw as JobType,
  };
  const hours = get('hours');
  if (hours !== undefined) out.hours = Number(hours);
  const sourceTypeId = get('source-type-id');
  if (sourceTypeId !== undefined) out.sourceTypeId = sourceTypeId;
  return out;
}

async function main(): Promise<void> {
  const args = parseArgs();

  const collector = await prisma.collector.findUnique({ where: { id: args.collectorId } });
  if (!collector) {
    // eslint-disable-next-line no-console
    console.error(`collector ${args.collectorId} not found`);
    process.exit(1);
  }
  if (!collector.enabled) {
    // eslint-disable-next-line no-console
    console.error(`collector ${args.collectorId} is disabled — enable it first`);
    process.exit(1);
  }

  const param: { hours?: number; sourceTypeId?: string } = {};
  if (args.hours !== undefined) param.hours = args.hours;
  if (args.sourceTypeId !== undefined) param.sourceTypeId = args.sourceTypeId;
  const hasParam = Object.keys(param).length > 0;

  const job = await prisma.collectJob.create({
    data: {
      collectorId: collector.id,
      type: args.type,
      status: 'PENDING',
      ...(hasParam && { param: param as object }),
    },
  });

  const data: CollectJobData = {
    jobId: job.id,
    collectorId: collector.id,
    type: args.type,
    ...(hasParam && { param }),
  };

  await collectQueue.add(args.type.toLowerCase(), data);

  // eslint-disable-next-line no-console
  console.log('enqueued:');
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ jobId: job.id, ...data }, null, 2));
}

main()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('fatal', err);
    process.exit(1);
  })
  .finally(async () => {
    await closeQueues();
    await closeRedis();
    await prisma.$disconnect();
  });
