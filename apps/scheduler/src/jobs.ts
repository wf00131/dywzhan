/**
 * Scheduler — cron jobs that drive the collector subsystem.
 *
 * Spec: docs/03-spec.md §5.3 / docs/05-collector-integration.md §5.
 *
 * Six schedules:
 *   1. INCREMENTAL_HOUR (1h)   — every :07 of each hour
 *   2. INCREMENTAL_HOUR (6h)   — every 6h at :13 (catches anything missed in #1)
 *   3. FULL                    — every Sunday at 03:23 UTC
 *   4. healthCheckAll          — every 10 minutes
 *   5. recomputeHotness        — daily at 04:17
 *   6. cleanupCollectLogs      — daily at 05:41 (retention 30d)
 *
 * Cron offsets are deliberately odd (07/13/23/41) per repository convention
 * — avoid every-script-in-the-world-runs-at-:00 traffic spikes upstream.
 */
import { addDays } from '@nebula/shared/utils';
import { collectorRepository, prisma } from '@nebula/db';
import { pickAdapter, type AdapterCtx } from '@nebula/adapters/source';
import cron, { type ScheduledTask } from 'node-cron';

import { logger } from './logger.js';
import { collectQueue, type CollectJobData } from './queues.js';

const COLLECT_LOG_RETENTION_DAYS = 30;
const COOL_DOWN_THRESHOLD = 0.3; // successRate below this → cool for 1 day
const COOL_DOWN_DAYS = 1;

/** Enqueue an incremental job for every eligible collector. */
export async function enqueueIncrementalAll(hours: number): Promise<number> {
  const collectors = await collectorRepository.listEligible();
  let enqueued = 0;
  for (const c of collectors) {
    const job = await prisma.collectJob.create({
      data: {
        collectorId: c.id,
        type: 'INCREMENTAL_HOUR',
        status: 'PENDING',
        param: { hours },
      },
    });
    const data: CollectJobData = {
      jobId: job.id,
      collectorId: c.id,
      type: 'INCREMENTAL_HOUR',
      param: { hours },
    };
    await collectQueue.add('incremental', data);
    enqueued += 1;
  }
  logger.info({ hours, enqueued }, 'enqueueIncrementalAll done');
  return enqueued;
}

/** Enqueue a full-collect job for every eligible collector. */
export async function enqueueFullAll(): Promise<number> {
  const collectors = await collectorRepository.listEligible();
  let enqueued = 0;
  for (const c of collectors) {
    const job = await prisma.collectJob.create({
      data: { collectorId: c.id, type: 'FULL', status: 'PENDING' },
    });
    const data: CollectJobData = {
      jobId: job.id,
      collectorId: c.id,
      type: 'FULL',
    };
    await collectQueue.add('full', data);
    enqueued += 1;
  }
  logger.info({ enqueued }, 'enqueueFullAll done');
  return enqueued;
}

/**
 * Probe every enabled collector via its adapter. Update successRate; cool
 * collectors that drift below the threshold.
 */
export async function healthCheckAll(): Promise<void> {
  const collectors = await collectorRepository.list({ pageSize: 100 });
  for (const c of collectors.items) {
    if (!c.enabled) continue;
    const adapter = pickAdapter(c.protocol);
    const ctx: AdapterCtx = {
      apiUrl: c.apiUrl,
      timeoutMs: c.timeoutMs,
      fetcher: globalThis.fetch.bind(globalThis),
      ...(c.referer && { referer: c.referer }),
      ...(c.userAgent && { userAgent: c.userAgent }),
    };
    try {
      const report = await adapter.healthCheck(ctx);
      await collectorRepository.recordRun(c.id, {
        success: report.ok,
        ...(report.error !== undefined && { error: report.error }),
      });
      if (!report.ok) {
        const refreshed = await collectorRepository.byId(c.id);
        if (refreshed && refreshed.successRate < COOL_DOWN_THRESHOLD && !refreshed.cooledUntil) {
          await collectorRepository.cool(c.id, addDays(new Date(), COOL_DOWN_DAYS));
          logger.warn(
            { id: c.id, successRate: refreshed.successRate },
            'collector cooled (successRate below threshold)',
          );
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await collectorRepository
        .recordRun(c.id, { success: false, error: message })
        .catch(() => undefined);
      logger.error({ id: c.id, err: message }, 'health check threw');
    }
  }
}

/** Multiplicative decay for hot scores: hot ← hot × 0.95 every day. */
export async function recomputeHotness(): Promise<{ updated: number }> {
  const updated = await prisma.$executeRaw`
    UPDATE "Vod" SET "hot" = "hot" * 0.95 WHERE "deletedAt" IS NULL
  `;
  logger.info({ updated }, 'hot decay applied');
  return { updated: Number(updated) };
}

/** Trim CollectLog older than 30 days. Retains structure of recent jobs. */
export async function cleanupCollectLogs(): Promise<{ deleted: number }> {
  const cutoff = new Date(Date.now() - COLLECT_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const deleted = await prisma.collectLog.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  logger.info({ deleted: deleted.count, retentionDays: COLLECT_LOG_RETENTION_DAYS }, 'logs purged');
  return { deleted: deleted.count };
}

interface SchedulerHandle {
  tasks: ScheduledTask[];
  stop: () => void;
}

/** Register all scheduled jobs. Returns a handle so the entry can stop them. */
export function registerSchedules(): SchedulerHandle {
  const tasks: ScheduledTask[] = [];

  const safeRun = (label: string, fn: () => Promise<unknown>) => {
    fn().catch((err) =>
      logger.error({ label, err: err instanceof Error ? err.message : String(err) }, 'job failed'),
    );
  };

  tasks.push(
    cron.schedule('7 * * * *', () => safeRun('incremental-1h', () => enqueueIncrementalAll(1))),
    cron.schedule('13 */6 * * *', () => safeRun('incremental-6h', () => enqueueIncrementalAll(6))),
    cron.schedule('23 3 * * 0', () => safeRun('full-weekly', () => enqueueFullAll())),
    cron.schedule('*/10 * * * *', () => safeRun('health-check', () => healthCheckAll())),
    cron.schedule('17 4 * * *', () => safeRun('hot-decay', () => recomputeHotness())),
    cron.schedule('41 5 * * *', () => safeRun('log-cleanup', () => cleanupCollectLogs())),
  );

  logger.info({ scheduled: tasks.length }, 'scheduler registered');

  return {
    tasks,
    stop: () => {
      for (const t of tasks) t.stop();
    },
  };
}
