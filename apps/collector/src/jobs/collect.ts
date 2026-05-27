/**
 * Collect-job handler — runs FULL / INCREMENTAL_HOUR / INCREMENTAL_CATEGORY /
 * MANUAL job types end-to-end.
 *
 * Flow (per spec §5.4):
 *   1. Acquire single-collector Redis lock to prevent overlap.
 *   2. Mark CollectJob.status = RUNNING.
 *   3. Loop pages 1..N from `JsonV10Adapter.fetchList`.
 *   4. For each item → processItem → tally counters; emit live logs.
 *   5. Checkpoint after each page (resilience to crashes).
 *   6. Record collector run + finalize CollectJob.
 *
 * Resilience:
 *   - BullMQ retries failed *page-level* errors via job.attempts.
 *   - Per-item parse errors don't abort the job; they just bump `failed`.
 *   - On crash + restart, BullMQ resumes the job and `checkpoint.lastPage`
 *     skips already-processed pages.
 */
import { collectorRepository } from '@nebula/db';
import { pickAdapter, type AdapterCtx, type RawVod } from '@nebula/adapters/source';
import { prisma } from '@nebula/db';
import { fingerprintOf } from '@nebula/shared/utils';
import type { Job } from 'bullmq';

import { emitLog } from '../live-log.js';
import { processItem } from '../process-item.js';
import type { CollectJobData } from '../queues.js';
import { mergeQueue, thumbnailQueue } from '../queues.js';
import { redis } from '../redis.js';

const LOCK_KEY = (collectorId: string) => `lock:collect:${collectorId}`;
const LOCK_TTL_SECONDS = 60 * 60; // 1 hour — longest realistic full-collection

export interface CollectJobResult {
  jobId: string;
  fetched: number;
  inserted: number;
  attached: number;
  failed: number;
  unmappedCategories: number;
  pages: number;
}

export async function handleCollectJob(job: Job<CollectJobData>): Promise<CollectJobResult> {
  const { jobId, collectorId, type, param } = job.data;

  const lockToken = `${jobId}:${Date.now()}`;
  const acquired = await redis.set(LOCK_KEY(collectorId), lockToken, 'EX', LOCK_TTL_SECONDS, 'NX');
  if (!acquired) {
    await emitLog(jobId, 'WARN', 'collector lock busy; aborting');
    throw new Error('collector busy');
  }

  try {
    const collector = await collectorRepository.byId(collectorId);
    if (!collector) {
      await emitLog(jobId, 'ERROR', `collector ${collectorId} not found`);
      throw new Error(`collector ${collectorId} not found`);
    }
    if (!collector.enabled) {
      await emitLog(jobId, 'WARN', `collector disabled — skipping`);
      throw new Error('collector disabled');
    }

    const adapter = pickAdapter(
      collector.protocol,
      (msg) => void emitLog(jobId, 'WARN', msg).catch(() => undefined),
    );

    const ctx: AdapterCtx = {
      apiUrl: collector.apiUrl,
      timeoutMs: collector.timeoutMs,
      fetcher: globalThis.fetch.bind(globalThis),
      ...(collector.referer && { referer: collector.referer }),
      ...(collector.userAgent && { userAgent: collector.userAgent }),
    };

    await prisma.collectJob.update({
      where: { id: jobId },
      data: { status: 'RUNNING', startedAt: new Date() },
    });
    await emitLog(jobId, 'INFO', `start ${type}`, { param });

    const checkpoint = await loadCheckpoint(jobId);
    let page = (checkpoint?.lastPage ?? 0) + 1;

    const counters: CollectJobResult = {
      jobId,
      fetched: checkpoint?.fetched ?? 0,
      inserted: checkpoint?.inserted ?? 0,
      attached: checkpoint?.attached ?? 0,
      failed: checkpoint?.failed ?? 0,
      unmappedCategories: checkpoint?.unmappedCategories ?? 0,
      pages: checkpoint?.lastPage ?? 0,
    };

    let totalPages = 1;
    while (page <= totalPages) {
      const listParams = buildListParams(type, param, page);
      const result = await adapter.fetchList(listParams, ctx);
      totalPages = result.pageCount;

      await emitLog(
        jobId,
        'DEBUG',
        `page ${page}/${totalPages} fetched ${result.items.length} items`,
      );

      for (const item of result.items) {
        try {
          const out = await processItem(item, collectorId);
          counters.fetched += 1;
          if (out.kind === 'inserted') counters.inserted += 1;
          else counters.attached += 1;
          if (out.unmappedCategory) counters.unmappedCategories += 1;

          await mergeQueue.add('merge', { fingerprint: fingerprintFor(item) });
          if (item.poster) {
            await thumbnailQueue.add('thumb', {
              vodId: out.vodId,
              posterUrl: item.poster,
            });
          }
        } catch (err) {
          counters.failed += 1;
          await emitLog(jobId, 'WARN', `item ${item.sourceId} failed`, {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      counters.pages = page;
      await saveCheckpoint(jobId, counters);
      await job.updateProgress(Math.min(99, Math.round((page / totalPages) * 100)));
      page += 1;
    }

    await prisma.collectJob.update({
      where: { id: jobId },
      data: {
        status: 'SUCCESS',
        finishedAt: new Date(),
        fetched: counters.fetched,
        inserted: counters.inserted,
        attached: counters.attached,
        failed: counters.failed,
      },
    });

    await collectorRepository.recordRun(collectorId, {
      success: true,
      insertedDelta: counters.inserted,
    });

    await emitLog(jobId, 'INFO', 'job complete', counters);
    return counters;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.collectJob
      .update({
        where: { id: jobId },
        data: { status: 'FAILED', finishedAt: new Date(), error: message },
      })
      .catch(() => undefined);
    await collectorRepository
      .recordRun(collectorId, { success: false, error: message })
      .catch(() => undefined);
    await emitLog(jobId, 'ERROR', `job failed: ${message}`);
    throw err;
  } finally {
    // Best-effort lock release. Token check prevents releasing a lock we no
    // longer own (e.g. job crashed past TTL and a new run grabbed it).
    const current = await redis.get(LOCK_KEY(collectorId));
    if (current === lockToken) {
      await redis.del(LOCK_KEY(collectorId));
    }
  }
}

interface JobCheckpoint {
  lastPage: number;
  fetched: number;
  inserted: number;
  attached: number;
  failed: number;
  unmappedCategories: number;
}

async function loadCheckpoint(jobId: string): Promise<JobCheckpoint | null> {
  const row = await prisma.collectJob.findUnique({
    where: { id: jobId },
    select: { checkpoint: true },
  });
  return (row?.checkpoint as JobCheckpoint | null) ?? null;
}

async function saveCheckpoint(jobId: string, counters: CollectJobResult): Promise<void> {
  const cp: JobCheckpoint = {
    lastPage: counters.pages,
    fetched: counters.fetched,
    inserted: counters.inserted,
    attached: counters.attached,
    failed: counters.failed,
    unmappedCategories: counters.unmappedCategories,
  };
  await prisma.collectJob.update({
    where: { id: jobId },
    data: {
      checkpoint: cp as object,
      fetched: counters.fetched,
      inserted: counters.inserted,
      attached: counters.attached,
      failed: counters.failed,
    },
  });
}

function buildListParams(
  type: CollectJobData['type'],
  param: CollectJobData['param'] | undefined,
  page: number,
): { hours?: number; typeId?: string; page: number; pageSize?: number } {
  const out: { hours?: number; typeId?: string; page: number; pageSize?: number } = {
    page,
  };
  if (type === 'INCREMENTAL_HOUR') {
    out.hours = param?.hours ?? 24;
  } else if (type === 'INCREMENTAL_CATEGORY') {
    if (param?.sourceTypeId) out.typeId = param.sourceTypeId;
  }
  return out;
}

function fingerprintFor(item: RawVod): string {
  // Re-derive the fingerprint rather than read it back from DB — keeps the
  // merge queue decoupled from the processItem outcome (and from any DB
  // round-trip jitter when we enqueue thousands of items per page).
  return fingerprintOf({
    title: item.title,
    ...(item.year !== undefined && { year: item.year }),
    ...(item.director !== undefined && { director: item.director }),
  });
}
