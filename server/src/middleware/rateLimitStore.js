import { MemoryStore } from 'express-rate-limit';
import { isRedisReady, redis } from '../config/redis.js';

const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { hits, redis.call('PTTL', KEYS[1]) }`;

export class RedisRateLimitStore {
  constructor(prefix = 'ratelimit:') {
    this.prefix = prefix;
    this.fallback = new MemoryStore();
    this.localKeys = false;
  }

  init(options) {
    this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  async increment(key) {
    if (!isRedisReady()) return this.fallback.increment(key);
    try {
      const [hits, ttl] = await redis.eval(INCREMENT_SCRIPT, {
        keys: [this.prefix + key],
        arguments: [String(this.windowMs)],
      });
      return { totalHits: hits, resetTime: new Date(Date.now() + Math.max(ttl, 0)) };
    } catch {
      return this.fallback.increment(key);
    }
  }

  async decrement(key) {
    if (!isRedisReady()) return this.fallback.decrement(key);
    await redis.decr(this.prefix + key).catch(() => {});
  }

  async resetKey(key) {
    await this.fallback.resetKey(key);
    if (isRedisReady()) await redis.del(this.prefix + key).catch(() => {});
  }
}
