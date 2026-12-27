import { logger } from '../utils/logger.js';

const HEALTH = new Set(['/health', '/api/health']);

// One JSON line per finished request. Health checks are logged only when the caller sent its
// own x-correlation-id (the web app does; the hosting platform's probe does not), so the probe
// every few seconds does not flood the log.
export function requestLogger(req, res, next) {
  if (HEALTH.has(req.path) && !req.get('x-correlation-id')) return next();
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
