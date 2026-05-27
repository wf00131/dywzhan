/**
 * Server-side BullMQ producer used by the BFF admin endpoints.
 *
 * This is intentionally a separate module from the collector / scheduler:
 *   - The web app runs on Vercel; long-lived workers do NOT exist here.
 *   - This client only enqueues (Queue + Redis publisher) and reads queue
 *     stats. It never spawns a Worker.
 *
 * Spec: docs/05-collector-integration.md §0.2 (cross-process boundaries).
 */
import { Queue } from 'bullmq';
import { Redis, type RedisOptions } from 'ioredis';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

const baseOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: false,
};

const globalForRedis = globalThis as unknown as {
  __nebulaBffRedis?: Redis;
  __nebulaBffSubscriber?: Redis;
};

function getRedis(): Redis {
  if (!globalForRedis.__nebulaBffRedis) {
    globalForRedis.__nebulaBffRedis = new Redis(REDIS_URL, baseOptions);
  }
  return globalForRedis.__nebulaBffRedis;
}

/** Subscriber needs a dedicated connection (Redis pub/sub protocol limitation). */
export function getSubscriber(): Redis {
  if (!globalForRedis.__nebulaBffSubscriber) {
    globalForRedis.__nebulaBffSubscriber = new Redis(REDIS_URL, baseOptions);
  }
  return globalForRedis.__nebulaBffSubscriber;
}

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

const globalForQueue = globalThis as unknown as {
  __nebulaCollectQueue?: Queue<CollectJobData>;
};

export function getCollectQueue(): Queue<CollectJobData> {
  if (!globalForQueue.__nebulaCollectQueue) {
    globalForQueue.__nebulaCollectQueue = new Queue<CollectJobData>(COLLECT_QUEUE, {
      connection: getRedis(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1_000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return globalForQueue.__nebulaCollectQueue;
}

/** Channel a collector worker publishes job logs on. */
export function logChannel(jobId: string): string {
  return `collect:logs:${jobId}`;
}
