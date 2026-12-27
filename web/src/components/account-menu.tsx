'use client';

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';

const ROLE_LABEL = { student: 'Student', staff: 'Staff', admin: 'Admin' } as const;

// The only part of the header that knows who is signed in. It reads the session in the
// browser, so the root layout stays static.
export function AccountMenu() {
  const { data: session, status } = useSession();

  if (status === 'loading') {
    return <span className="inline-block h-5 w-20 animate-pulse rounded bg-line" aria-hidden="true" />;
  }

  if (!session?.user) {
    return (
      <Link href="/login" className="font-medium text-accent hover:underline">
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <span className="text-muted">
        <span className="font-medium text-ink">{session.user.name}</span>{' '}
        <span className="rounded bg-paper px-1.5 py-0.5 text-xs">{ROLE_LABEL[session.user.role]}</span>
      </span>
      <button
        type="button"
        onClick={() => signOut({ redirectTo: '/' })}
        className="rounded border border-line px-2 py-1 hover:bg-paper"
      >
        Sign out
      </button>
    </div>
  );
}
