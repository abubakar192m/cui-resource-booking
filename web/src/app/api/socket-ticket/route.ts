import { apiFetch } from '@/lib/api';
import { correlationIdOf, errorResponse, isSameOrigin, json } from '@/lib/route-helpers';
import { logger } from '@/lib/logger';
import { readToken } from '@/lib/session';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

// The browser's Socket.IO client asks here for a 60-second ticket and connects to the API with
// it, so the API access token never leaves the server. Signed in: the ticket carries the user
// (own loan events). Signed out: a guest ticket (availability broadcasts only).
export async function POST(req: NextRequest) {
  const correlationId = correlationIdOf(req);
  if (!isSameOrigin(req)) {
    return json({ message: 'Cross-site request refused.', code: 'BAD_ORIGIN', correlationId }, 403, correlationId);
  }
  const token = await readToken(req.headers);
  try {
    const res = await apiFetch<{ ticket: string; expiresIn: number }>('/api/v1/socket-ticket', {
      method: 'POST',
      token: token?.accessToken,
      correlationId,
      cache: 'no-store',
      timeoutMs: 5000,
    });
    logger.child({ correlationId }).info({ path: '/api/socket-ticket', guest: !token }, 'socket ticket issued');
    return json({ ticket: res.ticket, expiresIn: res.expiresIn }, 200, correlationId);
  } catch (err) {
    return errorResponse(err, correlationId);
  }
}
