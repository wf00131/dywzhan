/**
 * Nebula Cinema · Scheduler logger.
 *
 * Mirrors the collector logger so dev workflow stays consistent across both
 * worker processes.
 */
import pino from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
  base: { service: 'scheduler' },
  ...(isDev && {
    transport: {
      target: 'pino-pretty',
      options: { translateTime: 'SYS:HH:MM:ss', colorize: true, ignore: 'pid,hostname,service' },
    },
  }),
});
