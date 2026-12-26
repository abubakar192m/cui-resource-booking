import { logger } from '../utils/logger.js';

const SKIP = new Set(['/health', '/api/health']);

// One JSON line per finished request.
export function requestLogger(req, res, next) {
  if (SKIP.has(req.path)) return next();
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level](
      {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
      },
      'request completed',
    );
  });
  next();
}
