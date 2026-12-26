import crypto from 'node:crypto';
import { isRedisReady, redis } from '../../config/redis.js';
import { logger } from '../../utils/logger.js';

export const KEYS = {
  listPrefix: 'equipment:list:',
  detail: (id) => `equipment:detail:${id}`,
  categories: 'equipment:categories',
  stock: 'equipment:stock',
};

export const TTL = { list: 300, detail: 300, categories: 600 };

async function safe(fn, fallback) {
  if (!isRedisReady()) return fallback;
  try {
    return await fn();
  } catch (err) {
    logger.warn(`cache operation failed: ${err.message}`);
    return fallback;
  }
}

export const listKey = (normalizedQuery) =>
  KEYS.listPrefix + crypto.createHash('sha1').update(JSON.stringify(normalizedQuery)).digest('hex');

export const getJson = (key) =>
  safe(async () => {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  }, null);

export const setJson = (key, value, ttlSeconds) =>
  safe(() => redis.set(key, JSON.stringify(value), 'EX', ttlSeconds), null);

export const invalidateCatalogue = (equipmentId) =>
  safe(async () => {
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', `${KEYS.listPrefix}*`, 'COUNT', 200);
      cursor = next;
      if (keys.length) await redis.del(...keys);
    } while (cursor !== '0');
    const extra = [KEYS.categories];
    if (equipmentId) extra.push(KEYS.detail(equipmentId));
    await redis.del(...extra);
  }, null);

export const getStock = (ids) =>
  safe(
    async () => {
      if (!ids.length) return new Map();
      const values = await redis.hmget(KEYS.stock, ...ids);
      return new Map(ids.map((id, i) => [id, values[i] === null ? null : Number(values[i])]));
    },
    new Map(ids.map((id) => [id, null])),
  );

// HMSET rather than multi-field HSET, which needs Redis >= 4.
export const setStock = (entries) =>
  safe(() => {
    const flat = Object.fromEntries(entries.map(([id, qty]) => [id, String(qty)]));
    return Object.keys(flat).length ? redis.hmset(KEYS.stock, flat) : null;
  }, null);

// Only adjust ids already in the hash (deltas don't race); missing ones are reloaded on read.
const ADJUST_SCRIPT = `
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then
  return redis.call('HINCRBY', KEYS[1], ARGV[1], ARGV[2])
end
return false`;

export const adjustStock = (equipmentId, delta) =>
  safe(() => redis.eval(ADJUST_SCRIPT, 1, KEYS.stock, equipmentId, delta), null);

export const removeStock = (equipmentId) => safe(() => redis.hdel(KEYS.stock, equipmentId), null);
