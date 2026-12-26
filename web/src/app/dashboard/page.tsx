import type { Metadata } from 'next';
import { MyLoans } from './my-loans';

export const metadata: Metadata = { title: 'My loans' };
// Dynamic: the content belongs to the signed-in user.
export const dynamic = 'force-dynamic';

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">My loans</h1>
        <p className="text-muted">Requests you have made, newest first.</p>
      </div>
      <MyLoans />
    </div>
  );
}
