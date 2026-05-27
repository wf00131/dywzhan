/**
 * Single shared ioredis connection for the collector workers.
 *
 * BullMQ requires a long-lived connection with `maxRetriesPerRequest: null`
 * for the blocking commands it uses. We expose the same instance to all
 * queues / workers / events to avoid connection sprawl.
 *
 * Pub/Sub for live log streaming uses a SEPARATE connection because subscribed
 * clients can't run regular commands (Redis protocol limitation). Use
 * `getRedisSubscriber()` for that.
 */
import { Redis, type RedisOptions } from 'ioredis';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

const baseOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: false,
};

export const redis: Redis = new Redis(REDIS_URL, baseOptions);

let subscriberSingleton: Redis | undefined;
export function getRedisSubscriber(): Redis {
  if (!subscriberSingleton) {
    subscriberSingleton = new Redis(REDIS_URL, baseOptions);
  }
  return subscriberSingleton;
}

let publisherSingleton: Redis | undefined;
export function getRedisPublisher(): Redis {
  // We can reuse the main `redis` connection for pub, but a dedicated one
  // makes throughput characteristics easier to reason about and lets us
  // disconnect publishers without affecting BullMQ.
  if (!publisherSingleton) {
    publisherSingleton = new Redis(REDIS_URL, baseOptions);
  }
  return publisherSingleton;
}

export async function closeRedis(): Promise<void> {
  await Promise.allSettled([redis.quit(), subscriberSingleton?.quit(), publisherSingleton?.quit()]);
}
