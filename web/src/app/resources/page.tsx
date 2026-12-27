import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Pagination } from '@/components/pagination';
import { ResourceCard } from '@/components/resource-card';
import { SearchForm } from '@/components/search-form';
import { listResources } from '@/lib/resources';
import { cleanPage, cleanQuery, resourcesHref } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Equipment' };
// SSR on every request: counts change whenever someone borrows or returns a unit.
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ResourcesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const page = cleanPage(sp.page);

  // Bad or redundant values (page=abc, page=-1, page=1, an empty or padded q) are replaced by
  // the clean URL, so the address bar always matches what is shown.
  const badPage = sp.page !== undefined && (page === 1 || sp.page !== String(page));
  const badQuery = sp.q !== undefined && (q === '' || sp.q !== q);
  if (badPage || badQuery) redirect(resourcesHref(q, page));

  // The middleware's id for this request, passed on to the API call.
  const correlationId = (await headers()).get('x-correlation-id') ?? undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Lab equipment</h1>
        <p className="text-muted">
          Live counts of free units. Open an item to request a loan.
        </p>
      </div>
      <SearchForm q={q} />
      <Suspense key={`${q}|${page}`} fallback={<ResultsSkeleton />}>
        <Results q={q} page={page} correlationId={correlationId} />
      </Suspense>
    </div>
  );
}

async function Results({ q, page, correlationId }: { q: string; page: number; correlationId?: string }) {
  const { data, meta } = await listResources({ q, page }, correlationId);

  if (meta.total === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line bg-card p-8 text-center">
        <p className="font-semibold">
          {q ? `No equipment matches “${q}”.` : 'No equipment has been added yet.'}
        </p>
        {q && (
          <Link href="/resources" className="mt-2 inline-block text-accent hover:underline">
            Clear the search
          </Link>
        )}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line bg-card p-8 text-center">
        <p className="font-semibold">There is no page {page}.</p>
        <Link
          href={resourcesHref(q, meta.totalPages)}
          className="mt-2 inline-block text-accent hover:underline"
        >
          Go to the last page ({meta.totalPages})
        </Link>
      </div>
    );
  }

  const from = (meta.page - 1) * meta.limit + 1;
  const to = from + data.length - 1;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted" aria-live="polite">
        Showing {from}–{to} of {meta.total} item{meta.total === 1 ? '' : 's'}
        {q ? ` for “${q}”` : ''}
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((resource) => (
          <ResourceCard key={resource.id} resource={resource} />
        ))}
      </ul>
      <Pagination q={q} page={meta.page} totalPages={meta.totalPages} />
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading equipment" className="flex flex-col gap-4">
      <div className="h-4 w-48 animate-pulse rounded bg-line" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-36 animate-pulse rounded-lg border border-line bg-card" />
        ))}
      </ul>
    </div>
  );
}
