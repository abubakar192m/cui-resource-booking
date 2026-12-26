import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted">404</p>
      <h1 className="text-2xl font-bold">We could not find that page</h1>
      <p className="text-muted">The link may be old, or the address may have a typo.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/resources"
          className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
        >
          Browse equipment
        </Link>
        <Link
          href="/"
          className="rounded-md border border-line bg-card px-4 py-2 font-medium hover:bg-paper"
        >
          Home
        </Link>
      </div>
    </section>
  );
}
