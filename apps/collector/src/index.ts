/**
 * Nebula Cinema · Collector worker entry.
 *
 * Boots the three BullMQ workers (collect / merge / thumbnail) and waits for
 * SIGINT/SIGTERM to drain gracefully.
 *
 * Spec: docs/03-spec.md §5 / docs/05-collector-integration.md §4.
 */
import { logger } from './logger.js';
import { closeQueues } from './queues.js';
import { closeRedis } from './redis.js';
import { startWorkers } from './workers.js';

async function main(): Promise<void> {
  const handle = startWorkers();

  const shutdown = async (signal: NodeJS.Signals) => {
    logger.info({ signal }, 'shutdown requested');
    try {
      await handle.close();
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
