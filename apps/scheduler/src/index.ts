/**
 * Nebula Cinema · Scheduler entry.
 *
 * Boots the cron schedules from ./jobs and waits for SIGINT/SIGTERM to drain.
 *
 * Spec: docs/03-spec.md §5.3 / docs/05-collector-integration.md §5.
 */
import { registerSchedules } from './jobs.js';
import { logger } from './logger.js';
import { closeQueues } from './queues.js';
import { closeRedis } from './redis.js';

async function main(): Promise<void> {
  const handle = registerSchedules();

  const shutdown = async (signal: NodeJS.Signals) => {
    logger.info({ signal }, 'shutdown requested');
    try {
      handle.stop();
      await closeQueues();
      await closeRedis();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error({ err: err instanceof Error ? err.message : String(err) }, 'fatal');
  process.exit(1);
});
