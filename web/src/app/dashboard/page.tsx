import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { isObjectId } from '@/lib/ids';
import { fetchAllResources } from '@/lib/resources';
import { MyLoans, type ResourceOption } from './my-loans';

export const metadata: Metadata = { title: 'My loans' };
// Dynamic: the content belongs to the signed-in user.
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  // Middleware already requires a session here; checked again on the server.
  const session = await auth();
  if (!session?.user) redirect('/login?callbackUrl=/dashboard');

  if (session.user.role !== 'student') {
    // The student endpoints would answer 403, so staff get a pointer instead of an error.
    return (
      <section className="flex flex-col gap-3 rounded-lg border border-line bg-card p-6">
        <h1 className="text-2xl font-bold">My loans</h1>
        <p className="text-muted">
          Loans are requested by students. As {session.user.role === 'admin' ? 'an admin' : 'lab staff'} you
          manage everyone&apos;s loans from the staff desk.
        </p>
        <div>
          <Link
            href="/staff"
            className="inline-block rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong"
          >
            Open the staff desk
          </Link>
        </div>
      </section>
    );
  }

  const sp = await searchParams;
  const wanted = typeof sp.resource === 'string' && isObjectId(sp.resource) ? sp.resource : '';
  const correlationId = (await headers()).get('x-correlation-id') ?? undefined;
  const resources = await fetchAllResources(correlationId);
  const options: ResourceOption[] = resources.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    location: r.location,
    availableQuantity: r.availableQuantity,
    totalQuantity: r.totalQuantity,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">My loans</h1>
        <p className="text-muted">Signed in as {session.user.name}. Requests you have made, newest first.</p>
      </div>
      <MyLoans resources={options} initialResourceId={options.some((o) => o.id === wanted) ? wanted : ''} />
    </div>
  );
}
