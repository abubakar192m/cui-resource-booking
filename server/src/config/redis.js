import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const baseOptions = {
  // Fail fast instead of queueing when Redis is down, so requests fall through to the DB.
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  connectTimeout: 2000,
  retryStrategy: (times) => Math.min(times * 500, 5000),
};

export const redis = new Redis(env.redisUrl, baseOptions);

let lastErrorLog = 0;
redis.on('error', (err) => {
  if (Date.now() - lastErrorLog > 30_000) {
    lastErrorLog = Date.now();
    logger.warn(`Redis unavailable (${err.code || err.message}); falling back to the database`);
  }
});
redis.on('ready', () => logger.info('Redis connected'));

export const isRedisReady = () => redis.status === 'ready';

export function waitForRedis(timeoutMs = 3000) {
  if (isRedisReady()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      redis.off('ready', onReady);
      resolve(false);
    }, timeoutMs);
    function onReady() {
      clearTimeout(timer);
      resolve(true);
    }
    redis.once('ready', onReady);
  });
}

export function createPubSubClients() {
  const options = { ...baseOptions, enableOfflineQueue: true, maxRetriesPerRequest: null };
  const pubClient = new Redis(env.redisUrl, options);
  const subClient = new Redis(env.redisUrl, options);
  for (const client of [pubClient, subClient]) client.on('error', () => {});
  return { pubClient, subClient };
}
