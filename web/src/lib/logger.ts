import pino from 'pino';

// One JSON line per event, with the same field names as the API's logs, so one
// correlationId can be followed across both.
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: { service: 'web' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: ['password', 'accessToken', 'token', 'headers.authorization', 'headers.cookie'],
    censor: '[redacted]',
  },
});
