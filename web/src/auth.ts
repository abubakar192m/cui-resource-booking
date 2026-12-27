import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { authConfig, SESSION_MAX_AGE_S } from './auth.config';
import { ApiError, ApiUnreachableError, apiFetch } from './lib/api';
import { logger } from './lib/logger';
import type { Role } from './lib/types';

// The codes reach the login form (signIn(...).code), so it can tell "wrong password" from
// "the API is down". They say nothing about which field was wrong.
class InvalidLogin extends CredentialsSignin {
  code = 'invalid_credentials';
}
class ServiceUnavailable extends CredentialsSignin {
  code = 'service_unavailable';
}
class TooManyAttempts extends CredentialsSignin {
  code = 'too_many_attempts';
}

interface LoginResponse {
  accessToken: string;
  user: { id: string; name: string; email: string; username: string | null; role: Role };
}

// The `exp` claim of the API's JWT (no verification needed: the API verifies it on every call).
function expiryOf(accessToken: string): number {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString());
    if (typeof payload.exp === 'number') return payload.exp * 1000;
  } catch {
    // fall through
  }
  return Date.now() + SESSION_MAX_AGE_S * 1000;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // Auth.js logs through Pino. A refused login is expected, so it is one info line, not a stack.
  logger: {
    error(error) {
      if (error instanceof CredentialsSignin || error.name === 'CredentialsSignin') {
        logger.info({ code: (error as CredentialsSignin).code }, 'sign-in refused');
      } else {
        logger.error({ err: error.message, name: error.name }, 'auth error');
      }
    },
    warn(code) {
      logger.warn({ code }, 'auth warning');
    },
    debug() {},
  },
  providers: [
    Credentials({
      credentials: {
        username: { label: 'Username' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const username = String(credentials?.username ?? '').trim();
        const password = String(credentials?.password ?? '');
        if (!username || !password) throw new InvalidLogin();

        try {
          const { accessToken, user } = await apiFetch<LoginResponse>('/api/v1/auth/login', {
            method: 'POST',
            body: { username, password },
            cache: 'no-store',
          });
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            accessToken,
            accessTokenExpires: expiryOf(accessToken),
          };
        } catch (err) {
          if (err instanceof ApiError && (err.status === 401 || err.status === 422)) {
            throw new InvalidLogin();
          }
          if (err instanceof ApiError && err.status === 429) throw new TooManyAttempts();
          logger.error(
            {
              correlationId: err instanceof ApiError || err instanceof ApiUnreachableError ? err.correlationId : undefined,
              err: err instanceof Error ? err.message : String(err),
            },
            'login could not reach the API',
          );
          throw new ServiceUnavailable();
        }
      },
    }),
  ],
});
