import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const socketOptions = {
  connectTimeout: 2000,
  reconnectStrategy: (retries) => Math.min(retries * 500, 5000),
};

// Commands fail fast while Redis is down (no offline queue), so callers fall back to MongoDB.
export const redis = createClient({
  url: env.redisUrl,
  disableOfflineQueue: true,
  socket: socketOptions,
});

let lastErrorLog = 0;
redis.on('error', (err) => {
  if (Date.now() - lastErrorLog > 30_000) {
    lastErrorLog = Date.now();
    logger.warn(
      { err: err.code || err.message },
      'Redis unavailable; falling back to the database',
    );
  }
});
redis.on('ready', () => logger.info('Redis connected'));

// Connects in the background and keeps retrying; nothing waits on it.
redis.connect().catch(() => {});

export const isRedisReady = () => redis.isReady;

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

// Separate connections for the Socket.IO adapter: a subscriber cannot run other commands.
export async function createPubSubClients() {
  const pubClient = redis.duplicate({ disableOfflineQueue: false });
  const subClient = redis.duplicate({ disableOfflineQueue: false });
  for (const client of [pubClient, subClient]) client.on('error', () => {});
  await Promise.all([pubClient.connect(), subClient.connect()]);
  return { pubClient, subClient };
}

export function closeRedis() {
  if (redis.isOpen) redis.destroy();
}
