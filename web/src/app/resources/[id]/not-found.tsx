import Link from 'next/link';

export default function ResourceNotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted">404</p>
      <h1 className="text-2xl font-bold">No such equipment</h1>
      <p className="text-muted">
        This item does not exist or has been withdrawn from the desk.
      </p>
      <div>
        <Link
          href="/resources"
          className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
        >
          Back to all equipment
        </Link>
      </div>
    </section>
  );
}
