import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { fetchAllResources } from '@/lib/resources';
import { EquipmentManager } from './equipment-manager';

export const metadata: Metadata = { title: 'Manage equipment' };
// SSR on every request: staff edit the current catalogue.
export const dynamic = 'force-dynamic';

export default async function ManageEquipmentPage() {
  // Middleware already guards /staff/*; the role is checked again here.
  const session = await auth();
  if (!session?.user) redirect('/login?callbackUrl=/staff/equipment');
  if (session.user.role !== 'staff') redirect('/forbidden');

  const correlationId = (await headers()).get('x-correlation-id') ?? undefined;
  const items = await fetchAllResources(correlationId);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm">
          <Link href="/staff" className="text-accent-strong underline-offset-2 hover:underline">
            ← Staff desk
          </Link>
        </p>
        <h1 className="text-2xl font-bold">Manage equipment</h1>
        <p className="text-muted">
          Add, edit or remove items. An item with pending or confirmed loans cannot be removed, and its total
          cannot go below the units on loan.
        </p>
      </div>
      <EquipmentManager items={items} />
    </div>
  );
}
