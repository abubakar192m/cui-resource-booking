import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(serverRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isTest = nodeEnv === 'test';
const isProd = nodeEnv === 'production';

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

function secret(name, devFallback) {
  if (isProd) return required(name);
  return process.env[name] || devFallback;
}

// TRUST_PROXY=1 on Render (one proxy hop in front of the app); 'loopback' locally.
function parseTrustProxy(value) {
  if (!value) return 'loopback';
  if (value === 'true') return true;
  if (value === 'false') return false;
  return /^\d+$/.test(value) ? Number(value) : value;
}

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const env = {
  nodeEnv,
  isTest,
  isProd,
  serverRoot,
  port: Number(process.env.PORT || 4000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  mongoUri: isTest
    ? required('TEST_MONGODB_URI', 'mongodb://localhost:27017/cui_booking_test')
    : required('MONGODB_URI', isProd ? undefined : 'mongodb://localhost:27017/cui_booking'),
  redisUrl: isTest ? process.env.TEST_REDIS_URL || `${redisUrl.replace(/\/\d+$/, '')}/1` : redisUrl,
  jwtAccessSecret: secret('JWT_ACCESS_SECRET', 'dev_access_secret'),
  jwtRefreshSecret: secret('JWT_REFRESH_SECRET', 'dev_refresh_secret'),
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7),
  allowedEmailDomain: (process.env.ALLOWED_EMAIL_DOMAIN || '').trim().toLowerCase(),
  authRateLimit: isTest ? 10_000 : Number(process.env.AUTH_RATE_LIMIT || 20),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  instanceId: process.env.INSTANCE_ID || `api-${process.env.PORT || 4000}`,
};
