/**
 * BullMQ queue definitions — three queues, one Redis connection.
 *
 * Spec: docs/05-collector-integration.md §4.
 *
 * Naming convention: `queue:<purpose>`. The colon prefix matches the rest of
 * Nebula's Redis key conventions (lock:*, parser:health:*, ...).
 */
import { Queue, QueueEvents } from 'bullmq';

import { redis } from './redis.js';

export const COLLECT_QUEUE = 'queue:collect';
export const MERGE_QUEUE = 'queue:merge';
export const THUMBNAIL_QUEUE = 'queue:thumbnail';

export interface CollectJobData {
  jobId: string;
  collectorId: string;
  type: 'FULL' | 'INCREMENTAL_HOUR' | 'INCREMENTAL_CATEGORY' | 'MANUAL';
  param?: {
    hours?: number;
    sourceTypeId?: string;
    ids?: string[];
    page?: number;
  };
}

export interface MergeJobData {
  fingerprint: string;
}

export interface ThumbnailJobData {
  vodId: string;
  posterUrl: string;
}

const sharedOpts = { connection: redis };

export const collectQueue = new Queue<CollectJobData>(COLLECT_QUEUE, {
  ...sharedOpts,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1_000 },
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 500 },
  },
});

export const mergeQueue = new Queue<MergeJobData>(MERGE_QUEUE, {
  ...sharedOpts,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 500 },
    removeOnComplete: { count: 1_000 },
    removeOnFail: { count: 1_000 },
  },
});

export const thumbnailQueue = new Queue<ThumbnailJobData>(THUMBNAIL_QUEUE, {
  ...sharedOpts,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2_000 },
    removeOnComplete: { count: 500 },
    removeOnFail: { count: 1_000 },
  },
});

/** QueueEvents — used by the BFF for real-time job-progress streaming. */
export const collectQueueEvents = new QueueEvents(COLLECT_QUEUE, sharedOpts);
export const mergeQueueEvents = new QueueEvents(MERGE_QUEUE, sharedOpts);
export const thumbnailQueueEvents = new QueueEvents(THUMBNAIL_QUEUE, sharedOpts);

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([
    collectQueue.close(),
    mergeQueue.close(),
    thumbnailQueue.close(),
    collectQueueEvents.close(),
    mergeQueueEvents.close(),
    thumbnailQueueEvents.close(),
  ]);
}
