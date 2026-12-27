'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

// Shared body of the error boundaries: says what failed and offers a retry that refetches
// the server data (router.refresh) and then re-renders the segment (reset).
export function ErrorPanel({
  title = 'Something went wrong',
  error,
  reset,
}: {
  title?: string;
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // In production Next.js hides server error messages, so the text is generic there.
  const unreachable = /not responding|fetch failed/i.test(error.message);

  return (
    <section role="alert" className="mx-auto flex max-w-xl flex-col gap-4 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted">
        {unreachable
          ? 'The equipment service is not responding. It may be waking up; try again in a few seconds.'
          : 'The page could not be loaded. Please try again.'}
      </p>
      {error.digest && <p className="text-xs text-muted">Reference: {error.digest}</p>}
      <div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(() => {
              router.refresh();
              reset();
            })
          }
          className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-60"
        >
          {pending ? 'Retrying…' : 'Try again'}
        </button>
      </div>
    </section>
  );
}
