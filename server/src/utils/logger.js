import pino from 'pino';
import { currentCorrelationId } from './requestContext.js';

const nodeEnv = process.env.NODE_ENV || 'development';

// JSON lines to stdout in every environment. For readable dev output, pipe through
// pino-pretty (`npm run dev:pretty`); it is never loaded as a transport in production.
export const logger = pino({
  level: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info'),
  base: { service: 'api' },
  // Every line written during a request carries that request's correlation id.
  mixin: () => {
    const correlationId = currentCorrelationId();
    return correlationId ? { correlationId } : {};
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'password',
      '*.password',
      'accessToken',
      '*.accessToken',
      'refreshToken',
      '*.refreshToken',
      'token',
      '*.token',
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
    ],
    censor: '[REDACTED]',
  },
});
