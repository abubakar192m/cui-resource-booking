import { API_BASE_URL } from '@/lib/api';
import { logger } from '@/lib/logger';
import { correlationIdOf } from '@/lib/correlation';

export const dynamic = 'force-dynamic';

// Healthy when the Express API answers its /health within 5 s without a 5xx. The body never
// contains internal URLs or error details. No login needed.
export async function GET(req: Request) {
  const correlationId = correlationIdOf(req);
  const log = logger.child({ correlationId });
  let api: 'up' | 'down' = 'down';
  try {
    const res = await fetch(`${API_BASE_URL}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      headers: { 'x-correlation-id': correlationId },
    });
    if (res.status < 500) api = 'up';
  } catch {
    api = 'down';
  }

  const healthy = api === 'up';
  log[healthy ? 'info' : 'warn']({ path: '/api/health', api }, 'health check');
  return Response.json(
    {
      status: healthy ? 'healthy' : 'unhealthy',
      uptime: Math.round(process.uptime() * 10) / 10,
      timestamp: new Date().toISOString(),
      dependencies: { api },
    },
    {
      status: healthy ? 200 : 503,
      headers: { 'x-correlation-id': correlationId, 'Cache-Control': 'no-store' },
    },
  );
}
