import type { NextAuthConfig } from 'next-auth';

// The API's access token lives for 15 minutes. The session must not outlast it (there is no
// refresh), so the cookie lifetime is a little shorter and the jwt callback also drops the
// session once the token's own expiry has passed.
export const SESSION_MAX_AGE_S = 14 * 60;

// Callbacks and pages only. middleware.ts imports this file, so it must not pull in the
// Credentials provider or anything that calls the API.
export const authConfig = {
  pages: { signIn: '/login' },
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE_S },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        // First call after sign-in: copy what the API returned into the encrypted JWT.
        token.id = user.id as string;
        token.role = user.role;
        token.accessToken = user.accessToken;
        token.accessTokenExpires = user.accessTokenExpires;
      }
      if (token.accessTokenExpires && Date.now() >= token.accessTokenExpires) return null;
      return token;
    },
    // What the browser can see (/api/auth/session): id, name and role. Never the access token.
    session({ session, token }) {
      return {
        expires: session.expires,
        user: { id: token.id, name: token.name ?? '', role: token.role },
      } as typeof session;
    },
  },
} satisfies NextAuthConfig;
