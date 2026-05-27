/**
 * Thumbnail job — cache external posters to R2 and update Vod.poster.
 *
 * Spec: docs/05-collector-integration.md §3 (thumb-worker step) + §8.4.
 *
 * MVP scope:
 *   - Skip URLs that already point at our R2 bucket (idempotent).
 *   - Skip when R2 env is unconfigured (dev mode without CF creds).
 *   - Future: actual download + upload + BlurHash. P5.7 wires this when we
 *     finalize R2 credentials. The current handler only logs intent so the
 *     queue stays drained and Vod rows still ship with the upstream URL.
 */
import { prisma } from '@nebula/db';
import type { Job } from 'bullmq';

import { logger } from '../logger.js';
import type { ThumbnailJobData } from '../queues.js';

export async function handleThumbnailJob(job: Job<ThumbnailJobData>): Promise<void> {
  const { vodId, posterUrl } = job.data;
  const r2Base = process.env.CF_R2_PUBLIC_BASE;

  if (!r2Base) {
    logger.debug({ vodId }, 'thumb: R2 not configured, leaving upstream poster URL');
    return;
  }

  if (posterUrl.startsWith(r2Base)) {
    logger.debug({ vodId }, 'thumb: poster already cached');
    return;
  }

  // TODO(P5.7): fetch posterUrl with the collector's UA/referer, upload to
  // R2 under `posters/<vodId>.<ext>`, compute BlurHash, then:
  //   await prisma.vod.update({ where: { id: vodId }, data: { poster: r2Url } });
  // For MVP we keep the upstream poster URL intact; the row already has it.
  await prisma.vod.findUnique({ where: { id: vodId }, select: { id: true } });
  logger.debug({ vodId, posterUrl }, 'thumb: queued (no-op MVP)');
}
