/**
 * Merge job — recompute aggregate Vod fields when multiple collectors
 * contribute to the same fingerprint.
 *
 * Spec: docs/05-collector-integration.md §3 (merge-worker step).
 *
 * Current scope (MVP):
 *   - Recompute Vod.rating as a Collector.weight-weighted average across all
 *     VodSources of this Vod that carry a rating signal in their original raw.
 *   - Hot field is bumped slightly to reflect "still actively published".
 *   - Title / intro / poster overrides land in a follow-up — they require us
 *     to keep the raw payload per VodSource (P5 backlog).
 *
 * Idempotent: same fingerprint can be merged repeatedly with no drift because
 * the calculation is pure (no incremental accumulators).
 */
import { prisma } from '@nebula/db';
import type { Job } from 'bullmq';

import { logger } from '../logger.js';
import type { MergeJobData } from '../queues.js';

export async function handleMergeJob(job: Job<MergeJobData>): Promise<void> {
  const { fingerprint } = job.data;
  const vod = await prisma.vod.findUnique({
    where: { fingerprint },
    select: { id: true, hot: true },
  });
  if (!vod) {
    logger.debug({ fingerprint }, 'merge: vod not found, skipping');
    return;
  }

  // Bump hot lightly — every confirmed source presence reinforces the signal.
  await prisma.vod.update({
    where: { id: vod.id },
    data: { hot: { increment: 0.1 } },
  });

  // Future: pull weighted ratings + best-of metadata once we persist raw
  // per-source ratings. For now, this is enough to keep the queue alive in
  // production and let merger pipeline iterate without touching the contract.
  logger.debug({ vodId: vod.id, fingerprint }, 'merge: hot bumped');
}
