// Reads the encrypted session JWT on the server, where the API access token lives.
// The browser never sees the token: /api/auth/session returns only id, name and role.
import { getToken, type JWT } from 'next-auth/jwt';

// Auth.js names the cookie __Secure-authjs.session-token on HTTPS. getToken must be told,
// or it looks for the plain name: login would then work on localhost and fail on Vercel.
export function isSecureRequest(headers: Headers): boolean {
  const proto = headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return (process.env.AUTH_URL ?? '').startsWith('https://');
}

export async function readToken(headers: Headers): Promise<JWT | null> {
  const token = await getToken({
    req: { headers },
    secret: process.env.AUTH_SECRET,
    secureCookie: isSecureRequest(headers),
  });
  if (!token?.accessToken) return null;
  // The session cookie can outlive the API token by a few seconds; treat that as signed out.
  if (token.accessTokenExpires && Date.now() >= token.accessTokenExpires) return null;
  return token;
}
