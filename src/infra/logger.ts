import pino, { LoggerOptions } from 'pino';
import { config } from '@/config/env';

const options: LoggerOptions = {
  level: config.LOG_LEVEL,
  base: { service: 'vpic-graphql-service', env: config.NODE_ENV },
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie'],
    remove: true,
  },
  formatters: {
    level: (label) => ({ level: label }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(config.LOG_PRETTY
    ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss.l' } } }
    : {}),
};

export const logger = pino(options);

export type Logger = typeof logger;
