import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AvailabilityBadge } from '@/components/availability-badge';
import { formatDate } from '@/lib/format';
import { allResourceIds, getResource } from '@/lib/resources';

// ISR: built once per item, refreshed at most every 60 seconds (and at once after a booking
// change, by tag). A slightly old count is safe because the API checks live stock on every
// loan request and answers 409 when the units are gone.
export const revalidate = 60;

export async function generateStaticParams() {
  return (await allResourceIds()).map((id) => ({ id }));
}

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const resource = await getResource(id).catch(() => null);
  return { title: resource?.name ?? 'Equipment' };
}

export default async function ResourcePage({ params }: { params: Params }) {
  const { id } = await params;
  // getResource returns null only for an API 404; other failures throw to error.tsx.
  const resource = await getResource(id);
  if (!resource) notFound();

  const free = resource.availableQuantity > 0;
  return (
    <article className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/resources" className="hover:underline">
          Equipment
        </Link>{' '}
        / <span className="text-ink">{resource.name}</span>
      </nav>

      <header className="flex flex-col gap-3">
        <span className="w-fit rounded bg-card px-2 py-0.5 text-xs text-muted ring-1 ring-line">
          {resource.category}
        </span>
        <h1 className="text-2xl font-bold sm:text-3xl">{resource.name}</h1>
        <AvailabilityBadge id={resource.id} available={resource.availableQuantity} total={resource.totalQuantity} />
      </header>

      <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
        <section className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5">
          <h2 className="font-semibold">About this item</h2>
          <p className="text-muted">{resource.description ?? 'No description yet.'}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Location</dt>
            <dd>{resource.location ?? 'Ask at the desk'}</dd>
            <dt className="text-muted">Units</dt>
            <dd>{resource.totalQuantity} in total</dd>
            <dt className="text-muted">Record updated</dt>
            <dd>{formatDate(resource.updatedAt)}</dd>
          </dl>
        </section>

        <aside className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5">
          <h2 className="font-semibold">Borrow</h2>
          {free ? (
            <Link
              href={`/dashboard?resource=${resource.id}#new-loan`}
              className="rounded-md bg-accent px-4 py-2 text-center font-medium text-white hover:bg-accent-strong"
            >
              Request a loan
            </Link>
          ) : (
            <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
              Every unit is out on loan right now.
            </p>
          )}
          <p className="text-xs text-muted">
            The count here can be up to a minute old. The desk checks the live stock when you send
            a request, so you are never given a unit that is not there.
          </p>
        </aside>
      </div>
    </article>
  );
}
