/**
 * Single ioredis connection for the auth package.
 *
 * Usage scope:
 *   - magic-code rate limiting (`auth:rl:email:<addr>`)
 *   - magic-code attempt counter (`auth:attempts:<token>`)
 *
 * Why a separate module from the collector's redis.ts: the auth package is
 * imported by the BFF (Vercel serverless), not by the long-lived workers.
 * Vercel's per-invocation isolation means we use globalThis to memo the
 * connection so HMR + warm starts don't leak handles.
 */
import { Redis, type RedisOptions } from 'ioredis';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

const baseOptions: RedisOptions = {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
};

const globalForRedis = globalThis as unknown as {
  __nebulaAuthRedis?: Redis;
};

export function getAuthRedis(): Redis {
  if (!globalForRedis.__nebulaAuthRedis) {
    globalForRedis.__nebulaAuthRedis = new Redis(REDIS_URL, baseOptions);
  }
  return globalForRedis.__nebulaAuthRedis;
}
