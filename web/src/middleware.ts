import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from './auth.config';
import { VALID_CORRELATION_ID } from './lib/correlation';
import { logger } from './lib/logger';

const { auth } = NextAuth(authConfig);

// One middleware for both jobs: the correlation id for every request (pages and /api alike)
// and the route protection for /dashboard (signed in) and /staff (staff role only).
export default auth((req) => {
  const incoming = req.headers.get('x-correlation-id');
  const correlationId = incoming && VALID_CORRELATION_ID.test(incoming) ? incoming : crypto.randomUUID();
  const { pathname } = req.nextUrl;
  const needsLogin = pathname.startsWith('/dashboard') || pathname.startsWith('/staff');

  let res: NextResponse;
  if (needsLogin && !req.auth) {
    const url = new URL('/login', req.nextUrl);
    url.searchParams.set('callbackUrl', pathname);
    res = NextResponse.redirect(url);
  } else if (pathname.startsWith('/staff') && req.auth?.user.role !== 'staff') {
    res = NextResponse.redirect(new URL('/forbidden', req.nextUrl));
  } else {
    const headers = new Headers(req.headers);
    headers.set('x-correlation-id', correlationId);
    res = NextResponse.next({ request: { headers } });
  }

  res.headers.set('x-correlation-id', correlationId);
  logger.info({ correlationId, method: req.method, path: pathname }, 'request received');
  return res;
});

export const config = {
  runtime: 'nodejs',
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
