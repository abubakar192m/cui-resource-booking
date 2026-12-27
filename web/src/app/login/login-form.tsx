'use client';

import { getSession, signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { safeCallbackUrl } from '@/lib/safe-redirect';

// signIn() gives back the code set in auth.ts, so each cause gets its own message.
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Wrong username or password.',
  service_unavailable:
    'The booking service is not responding right now. Please try again in a minute.',
  too_many_attempts: 'Too many sign-in attempts. Please wait a few minutes and try again.',
};

export function LoginForm() {
  const params = useSearchParams();
  const callbackUrl = safeCallbackUrl(params?.get('callbackUrl'));
  const expired = params?.get('reason') === 'expired';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await signIn('credentials', { username, password, redirect: false });
      if (!res || res.error) {
        setError(MESSAGES[res?.code ?? ''] ?? MESSAGES.service_unavailable);
        return;
      }
      const session = await getSession();
      const home = session?.user.role === 'staff' ? '/staff' : '/dashboard';
      // A full page load, not router.replace: the header links were prefetched while signed
      // out, and the client router would reuse those cached "go to /login" redirects.
      window.location.assign(callbackUrl ?? home);
    } catch {
      setError(MESSAGES.service_unavailable);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5">
      {expired && (
        <p role="status" className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
          Your session has ended. Please sign in again.
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="username" className="text-sm font-medium">
          Username
        </label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="rounded-md border border-line px-3 py-2"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-md border border-line px-3 py-2"
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-60"
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
