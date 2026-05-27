/**
 * Single ioredis connection for the scheduler — used by BullMQ Queue.
 *
 * Why separate from the collector's connection: scheduler runs as its own
 * Node process. They share REDIS_URL but never the same in-process client.
 */
import { Redis, type RedisOptions } from 'ioredis';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

const baseOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: false,
};

export const redis: Redis = new Redis(REDIS_URL, baseOptions);

export async function closeRedis(): Promise<void> {
  await redis.quit();
}
