'use client';

import Link from 'next/link';

// The interactive part of the dashboard (loan list and request form).
export function MyLoans() {
  return (
    <div className="rounded-lg border border-dashed border-line bg-card p-8 text-center">
      <p className="font-semibold">Sign in to see your loans.</p>
      <Link href="/login" className="mt-2 inline-block text-accent hover:underline">
        Sign in
      </Link>
    </div>
  );
}
