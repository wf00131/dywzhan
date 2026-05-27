/**
 * BullMQ producer client — pushes jobs to the collector queues.
 *
 * The scheduler does NOT process jobs (no Worker). It only writes. Keeping
 * write-only access here makes the scheduler resilient to misconfiguration
 * (a missing queue concurrency setting can never accidentally consume jobs).
 */
import { Queue } from 'bullmq';

import { redis } from './redis.js';

// Must match apps/collector/src/queues.ts — BullMQ 5.x rejects `:` in names.
export const COLLECT_QUEUE = 'queue-collect';

export interface CollectJobData {
  jobId: string;
  collectorId: string;
  type: 'FULL' | 'INCREMENTAL_HOUR' | 'INCREMENTAL_CATEGORY' | 'MANUAL';
  param?: {
    hours?: number;
    sourceTypeId?: string;
  };
}

export const collectQueue = new Queue<CollectJobData>(COLLECT_QUEUE, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1_000 },
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 500 },
  },
});

export async function closeQueues(): Promise<void> {
  await collectQueue.close();
}
