// Shared plumbing for the Route Handlers that stand between the browser and the API.
import type { JWT } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import { ApiError, ApiUnreachableError } from './api';
import { correlationIdOf } from './correlation';
import { logger } from './logger';
import { readToken } from './session';
import type { Role } from './types';

export { correlationIdOf };

export function json(body: unknown, status: number, correlationId: string) {
  return NextResponse.json(body, { status, headers: { 'x-correlation-id': correlationId } });
}

// The API's status and message go to the browser unchanged (a 409 stays a 409).
export function errorResponse(err: unknown, correlationId: string) {
  if (err instanceof ApiError) {
    return json(
      { message: err.message, code: err.code, correlationId: err.correlationId ?? correlationId, details: err.details },
      err.status,
      correlationId,
    );
  }
  if (err instanceof ApiUnreachableError) {
    logger.error({ correlationId, err: err.message }, 'API unreachable');
    return json({ message: err.message, code: 'SERVICE_UNAVAILABLE', correlationId }, 503, correlationId);
  }
  logger.error({ correlationId, err: err instanceof Error ? err.message : String(err) }, 'route handler failed');
  return json({ message: 'Something went wrong. Please try again.', code: 'INTERNAL_ERROR', correlationId }, 500, correlationId);
}

// Changing requests must come from this site's own pages: the Origin's host must be the host
// the request was sent to. (The raw Host header is used too, because nextUrl rewrites
// 127.0.0.1 to localhost.)
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [req.headers.get('x-forwarded-host'), req.headers.get('host'), req.nextUrl.host]
    .filter((h): h is string => Boolean(h))
    .map((h) => h.split(',')[0].trim());
  return hosts.includes(originHost);
}

const FORBIDDEN_MESSAGE: Record<Role, string> = {
  student: 'Only students can do this.',
  staff: 'Only lab staff can do this.',
  admin: 'Only admins can do this.',
};

interface Context<P> {
  req: NextRequest;
  token: JWT;
  correlationId: string;
  params: P;
}

// Wraps a handler with: origin check (for changes), sign-in check (401), role check (403),
// error mapping and one log line. The role is checked here again even though the pages that
// call these handlers are already protected by middleware.
export function withRole<P extends object = object>(
  role: Role,
  options: { mutating?: boolean },
  handler: (ctx: Context<P>) => Promise<Response>,
) {
  return async (req: NextRequest, route: { params: Promise<P> }) => {
    const correlationId = correlationIdOf(req);
    const started = Date.now();
    let res: Response;
    if (options.mutating && !isSameOrigin(req)) {
      res = json({ message: 'Cross-site request refused.', code: 'BAD_ORIGIN', correlationId }, 403, correlationId);
    } else {
      const token = await readToken(req.headers);
      if (!token) {
        res = json({ message: 'Please sign in again.', code: 'UNAUTHORIZED', correlationId }, 401, correlationId);
      } else if (token.role !== role) {
        res = json({ message: FORBIDDEN_MESSAGE[role], code: 'FORBIDDEN', correlationId }, 403, correlationId);
      } else {
        try {
          res = await handler({ req, token, correlationId, params: await route.params });
        } catch (err) {
          res = errorResponse(err, correlationId);
        }
      }
    }
    // A child logger, so every line of this request carries the same correlationId.
    logger.child({ correlationId }).info(
      { method: req.method, path: req.nextUrl.pathname, status: res.status, durationMs: Date.now() - started },
      'route handler completed',
    );
    return res;
  };
}

export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}
