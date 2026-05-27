/**
 * Worker process boot — wires BullMQ Workers to job handlers.
 *
 * Concurrency: per spec §4.1 — 4/2/2 for collect/merge/thumbnail.
 * Override via env: COLLECTOR_CONCURRENCY / MERGE_CONCURRENCY / THUMB_CONCURRENCY.
 */
import { Worker } from 'bullmq';

import { handleCollectJob } from './jobs/collect.js';
import { handleMergeJob } from './jobs/merge.js';
import { handleThumbnailJob } from './jobs/thumb.js';
import { logger } from './logger.js';
import { COLLECT_QUEUE, MERGE_QUEUE, THUMBNAIL_QUEUE } from './queues.js';
import { redis } from './redis.js';

function readConcurrency(envKey: string, fallback: number): number {
  const v = process.env[envKey];
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : fallback;
}

export function startWorkers(): { close: () => Promise<void> } {
  const collectWorker = new Worker(COLLECT_QUEUE, handleCollectJob, {
    connection: redis,
    concurrency: readConcurrency('COLLECTOR_CONCURRENCY', 4),
  });
  const mergeWorker = new Worker(MERGE_QUEUE, handleMergeJob, {
    connection: redis,
    concurrency: readConcurrency('MERGE_CONCURRENCY', 2),
  });
  const thumbWorker = new Worker(THUMBNAIL_QUEUE, handleThumbnailJob, {
    connection: redis,
    concurrency: readConcurrency('THUMB_CONCURRENCY', 2),
  });

  for (const w of [collectWorker, mergeWorker, thumbWorker]) {
    w.on('failed', (job, err) => {
      logger.error(
        { queue: w.name, jobId: job?.id, attemptsMade: job?.attemptsMade, err: err.message },
        'job failed',
      );
    });
    w.on('error', (err) => {
      logger.error({ queue: w.name, err: err.message }, 'worker error');
    });
  }

  logger.info(
    {
      collect: collectWorker.opts.concurrency,
      merge: mergeWorker.opts.concurrency,
      thumb: thumbWorker.opts.concurrency,
    },
    'workers up',
  );

  return {
    close: async () => {
      await Promise.allSettled([collectWorker.close(), mergeWorker.close(), thumbWorker.close()]);
    },
  };
}
