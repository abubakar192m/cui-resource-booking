'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, signOut } from 'next-auth/react';
import { useState } from 'react';
import { HttpError, isRetryable } from '@/lib/http';
import { LiveUpdatesProvider } from '@/lib/live';

// An expired or revoked API token comes back as 401: sign out and explain on the login page.
function onAuthError(error: unknown) {
  if (error instanceof HttpError && error.status === 401) {
    void signOut({ redirectTo: '/login?reason=expired' });
  }
}

export function Providers({ children }: { children: React.ReactNode }) {
  // Created once per browser tab (state, not module level), so requests never share a cache.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: onAuthError }),
        mutationCache: new MutationCache({ onError: onAuthError }),
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: (failureCount, error) => isRetryable(error) && failureCount < 2,
          },
          mutations: { retry: false },
        },
      }),
  );

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <LiveUpdatesProvider url={process.env.NEXT_PUBLIC_SOCKET_URL}>{children}</LiveUpdatesProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
