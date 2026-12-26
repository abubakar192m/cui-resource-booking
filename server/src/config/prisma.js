import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

export const prisma = new PrismaClient({
  datasources: { db: { url: env.databaseUrl } },
  log: env.isTest ? [] : env.isProd ? ['error'] : ['warn', 'error'],
});

export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };
