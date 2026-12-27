import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { readToken } from '@/lib/session';
import { cleanStatus, listStaffBookings, STAFF_STATUSES } from '@/lib/staff';
import { STATUS_TEXT } from '../dashboard/loans-shared';
import { StatusControls } from './status-controls';

export const metadata: Metadata = { title: 'Staff desk' };
// SSR on every request: staff act on the current state of every loan.
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function StaffPage({ searchParams }: { searchParams: SearchParams }) {
  // Middleware already sends everyone but staff away; the role is checked again here.
  const session = await auth();
  if (!session?.user) redirect('/login?callbackUrl=/staff');
  if (session.user.role !== 'staff') redirect('/forbidden');

  const requestHeaders = await headers();
  const token = await readToken(requestHeaders);
  if (!token) redirect('/login?reason=expired&callbackUrl=/staff');

  const sp = await searchParams;
  const status = cleanStatus(one(sp.status));
  let result;
  try {
    result = await listStaffBookings(
      { status, page: one(sp.page) },
      token.accessToken,
      requestHeaders.get('x-correlation-id') ?? undefined,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect('/login?reason=expired&callbackUrl=/staff');
    throw err;
  }
  const { data: loans, meta } = result;
  const href = (s: string | null, page = 1) => {
    const params = new URLSearchParams();
    if (s) params.set('status', s);
    if (page > 1) params.set('page', String(page));
    const q = params.toString();
    return q ? `/staff?${q}` : '/staff';
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Staff desk</h1>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/staff/insights"
              className="rounded-md border border-line bg-card px-3 py-1.5 text-sm font-medium hover:bg-paper"
            >
              Insights
            </Link>
            <Link
              href="/staff/equipment"
              className="rounded-md border border-line bg-card px-3 py-1.5 text-sm font-medium hover:bg-paper"
            >
              Manage equipment
            </Link>
          </div>
        </div>
        <p className="text-muted">
          Every loan request. Confirm a request when the units are set aside, and mark it returned
          when they come back.
        </p>
      </div>

      <nav aria-label="Filter by status" className="flex flex-wrap gap-2 text-sm">
        {[null, ...STAFF_STATUSES].map((s) => (
          <Link
            key={s ?? 'all'}
            href={href(s)}
            aria-current={s === status ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 ${
              s === status ? 'border-accent bg-accent-soft font-medium text-accent-strong' : 'border-line bg-card hover:bg-paper'
            }`}
          >
            {s ? s[0].toUpperCase() + s.slice(1) : 'All'}
          </Link>
        ))}
      </nav>

      {loans.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line bg-card p-6 text-center text-muted">
          No {status ?? ''} loans.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {loans.map((loan) => (
            <li key={loan.id} className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-1">
                <p className="font-semibold">
                  {loan.equipment?.name ?? 'Equipment'} · {loan.quantity} unit{loan.quantity === 1 ? '' : 's'}
                </p>
                <p className="text-sm text-muted">
                  {loan.user?.name ?? 'Student'} ({loan.user?.email ?? 'no email'}) · {formatDate(loan.startDate)} to{' '}
                  {formatDate(loan.endDate)}
                </p>
                {loan.purpose && <p className="text-sm text-muted">{loan.purpose}</p>}
                <p className="text-sm">
                  Status: <strong>{STATUS_TEXT[loan.status]}</strong>
                  {loan.overdue && (
                    <span className="ml-2 rounded-full border border-danger/40 bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
                      Overdue
                    </span>
                  )}
                </p>
              </div>
              <StatusControls loanId={loan.id} status={loan.status} />
            </li>
          ))}
        </ul>
      )}

      {meta.totalPages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {meta.page > 1 ? (
            <Link href={href(status, meta.page - 1)} className="rounded-md border border-line bg-card px-3 py-1.5">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {meta.page} of {meta.totalPages} · {meta.total} loans
          </span>
          {meta.page < meta.totalPages ? (
            <Link href={href(status, meta.page + 1)} className="rounded-md border border-line bg-card px-3 py-1.5">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
