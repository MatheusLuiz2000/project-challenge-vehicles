import { PrismaClient } from '@prisma/client';
import { config } from '@/config/env';
import { logger } from '@/infra/logger';

export const prisma = new PrismaClient({
  datasources: { db: { url: config.DATABASE_URL } },
  log: [
    { emit: 'event', level: 'warn' },
    { emit: 'event', level: 'error' },
  ],
});

prisma.$on('warn', (event) => logger.warn({ target: event.target }, event.message));
prisma.$on('error', (event) => logger.error({ target: event.target }, event.message));
