import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Not allowed' };

// SSG. Middleware sends users here when their role may not open a page.
export default function ForbiddenPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-danger">403 · Not allowed</p>
      <h1 className="text-2xl font-bold">This page is for lab staff only</h1>
      <p className="text-muted">
        You are signed in, but your account does not have the staff role. Students can browse
        equipment and manage their own loans from <strong>My loans</strong>.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/dashboard"
          className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
        >
          Go to my loans
        </Link>
        <Link
          href="/resources"
          className="rounded-md border border-line bg-card px-4 py-2 font-medium hover:bg-paper"
        >
          Browse equipment
        </Link>
      </div>
    </section>
  );
}
