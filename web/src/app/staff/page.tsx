import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Staff desk' };
// SSR on every request: staff act on the current state of every loan.
export const dynamic = 'force-dynamic';

export default function StaffPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Staff desk</h1>
        <p className="text-muted">Every loan request, with controls to move it forward.</p>
      </div>
    </div>
  );
}
