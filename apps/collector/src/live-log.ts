/**
 * Live-log streaming bridge.
 *
 * Workers call `emitLog(jobId, level, message, detail?)`:
 *   1. Persists the log entry to Postgres CollectLog (audit trail).
 *   2. Publishes the event on Redis channel `collect:logs:<jobId>` so the BFF
 *      SSE endpoint can stream it to the admin panel in real time.
 *
 * Both branches use Promise.allSettled so a Redis hiccup doesn't lose audit
 * data and a Postgres hiccup doesn't break the live stream.
 */
import { prisma } from '@nebula/db';
import type { LogLevel } from '@prisma/client';

import { logger } from './logger.js';
import { getRedisPublisher } from './redis.js';

export interface LiveLogPayload {
  ts: string;
  level: LogLevel;
  message: string;
  detail?: unknown;
}

export function logChannel(jobId: string): string {
  return `collect:logs:${jobId}`;
}

export async function emitLog(
  jobId: string,
  level: LogLevel,
  message: string,
  detail?: unknown,
): Promise<void> {
  const payload: LiveLogPayload = { ts: new Date().toISOString(), level, message };
  if (detail !== undefined) payload.detail = detail;

  // Mirror to in-process logger so a developer running `pnpm dev` sees it.
  logger[mapLevel(level)]({ jobId, detail }, message);

  await Promise.allSettled([
    prisma.collectLog.create({
      data: {
        jobId,
        level,
        message,
        ...(detail !== undefined && { detail: detail as object }),
      },
    }),
    getRedisPublisher().publish(logChannel(jobId), JSON.stringify(payload)),
  ]);
}

function mapLevel(level: LogLevel): 'debug' | 'info' | 'warn' | 'error' {
  switch (level) {
    case 'DEBUG':
      return 'debug';
    case 'INFO':
      return 'info';
    case 'WARN':
      return 'warn';
    case 'ERROR':
      return 'error';
    default: {
      const _exhaustive: never = level;
      return _exhaustive;
    }
  }
}
