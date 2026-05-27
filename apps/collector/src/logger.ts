/**
 * Nebula Cinema · Pino logger for the collector + scheduler workers.
 *
 * Why a shared module: lets us swap the transport (stdout JSON in prod,
 * pretty-printed in dev) in one place. Workers / jobs only see `logger`.
 */
import pino from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
  base: { service: 'collector' },
  ...(isDev && {
    transport: {
      target: 'pino-pretty',
      options: { translateTime: 'SYS:HH:MM:ss', colorize: true, ignore: 'pid,hostname,service' },
    },
  }),
});

export type Logger = typeof logger;
