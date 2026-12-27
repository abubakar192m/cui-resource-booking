import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { readToken } from '@/lib/session';
import type { Insights } from '@/lib/types';
import { RemindButton } from './remind-button';

export const metadata: Metadata = { title: 'Insights' };
// SSR on every request: the figures are live counts.
export const dynamic = 'force-dynamic';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;
const WEEK = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });

function Tile({ label, value, note, alert }: { label: string; value: string; note: string; alert?: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-card p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`text-3xl font-bold tabular-nums ${alert ? 'text-danger' : ''}`}>{value}</p>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );
}

// One horizontal bar per row, one hue; the number is written beside every bar, so the bar
// length is never the only way to read it.
function BarRow({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const width = max > 0 ? Math.max((value / max) * 100, value > 0 ? 2 : 0) : 0;
  return (
    <li className="grid grid-cols-[minmax(7rem,10rem)_1fr_auto] items-center gap-3 text-sm" title={`${label}: ${text}`}>
      <span className="truncate">{label}</span>
      <span className="h-3 rounded-r bg-paper" aria-hidden="true">
        <span className="block h-3 rounded-r bg-accent" style={{ width: `${width}%` }} />
      </span>
      <span className="tabular-nums text-muted">{text}</span>
    </li>
  );
}

function Panel({ title, children, id }: { title: string; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function InsightsPage() {
  // Middleware already guards /staff/*; the role is checked again here.
  const session = await auth();
  if (!session?.user) redirect('/login?callbackUrl=/staff/insights');
  if (session.user.role !== 'staff') redirect('/forbidden');

  const requestHeaders = await headers();
  const token = await readToken(requestHeaders);
  if (!token) redirect('/login?reason=expired&callbackUrl=/staff/insights');

  let data: Insights;
  try {
    ({ data } = await apiFetch<{ data: Insights }>('/api/v1/insights', {
      token: token.accessToken,
      correlationId: requestHeaders.get('x-correlation-id') ?? undefined,
      cache: 'no-store',
    }));
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect('/login?reason=expired&callbackUrl=/staff/insights');
    throw err;
  }

  const weekMax = Math.max(...data.weekly.map((w) => w.requests));
  const topMax = Math.max(0, ...data.topItems.map((i) => i.loans));
  const busiest = data.weekly.reduce((best, w) => (w.requests > best.requests ? w : best), data.weekly[0]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm">
          <Link href="/staff" className="text-accent-strong underline-offset-2 hover:underline">
            ← Staff desk
          </Link>
        </p>
        <h1 className="text-2xl font-bold">Insights</h1>
        <p className="text-muted">
          How the lab&apos;s equipment is used, built live from the loan records. Updated {formatDate(data.generatedAt)}.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Waiting for approval" value={String(data.totals.pending)} note="pending requests" />
        <Tile label="Out on loan" value={String(data.totals.confirmed)} note="confirmed loans" />
        <Tile
          label="Overdue"
          value={String(data.totals.overdue)}
          note="confirmed and past the end date"
          alert={data.totals.overdue > 0}
        />
        <Tile
          label="Units in use"
          value={percent(data.utilization.ratio)}
          note={`${data.utilization.onLoan} of ${data.utilization.total} units`}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Requests per week" id="weekly-heading">
          <figure className="flex flex-col gap-2">
            <div className="flex h-40 items-end gap-2 border-b border-line" aria-hidden="true">
              {data.weekly.map((w) => (
                <div
                  key={w.weekStart}
                  className="group relative flex h-full flex-1 items-end"
                  title={`Week of ${WEEK.format(new Date(w.weekStart))}: ${plural(w.requests, 'request')}, ${plural(w.units, 'unit')}`}
                >
                  <div
                    className="w-full rounded-t bg-accent group-hover:bg-accent-strong"
                    style={{ height: `${weekMax ? (w.requests / weekMax) * 100 : 0}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-2 text-xs text-muted" aria-hidden="true">
              {data.weekly.map((w) => (
                <span key={w.weekStart} className="flex-1 text-center">
                  {WEEK.format(new Date(w.weekStart))}
                </span>
              ))}
            </div>
            <figcaption className="text-sm text-muted">
              {weekMax > 0
                ? `Busiest: week of ${WEEK.format(new Date(busiest.weekStart))} with ${plural(busiest.requests, 'request')}.`
                : 'No requests in the last eight weeks.'}
            </figcaption>
          </figure>
          <details className="text-sm">
            <summary className="cursor-pointer text-accent-strong">Show as a table</summary>
            <table className="mt-2 w-full text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="py-1 font-medium">Week of</th>
                  <th className="py-1 text-right font-medium">Requests</th>
                  <th className="py-1 text-right font-medium">Units</th>
                </tr>
              </thead>
              <tbody>
                {data.weekly.map((w) => (
                  <tr key={w.weekStart} className="border-b border-line/60">
                    <td className="py-1">{WEEK.format(new Date(w.weekStart))}</td>
                    <td className="py-1 text-right tabular-nums">{w.requests}</td>
                    <td className="py-1 text-right tabular-nums">{w.units}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Panel>

        <Panel title="Units in use by category" id="category-heading">
          <ul className="flex flex-col gap-2">
            {data.categories.map((c) => (
              <BarRow
                key={c.category}
                label={c.category}
                value={c.ratio}
                max={1}
                text={`${c.onLoan} of ${c.total} (${percent(c.ratio)})`}
              />
            ))}
          </ul>
        </Panel>

        <Panel title="Most requested items" id="top-heading">
          {data.topItems.length === 0 ? (
            <p className="text-muted">No loans yet.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {data.topItems.map((item) => (
                <BarRow
                  key={item.id}
                  label={item.name}
                  value={item.loans}
                  max={topMax}
                  text={`${plural(item.loans, 'loan')} · ${plural(item.units, 'unit')}`}
                />
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Waitlist demand" id="waitlist-heading">
          {data.waitlist.length === 0 ? (
            <p className="text-muted">Nobody is waiting for an item.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {data.waitlist.map((w) => (
                <li key={w.id} className="flex justify-between gap-3 border-b border-line/60 pb-2 last:border-b-0">
                  <span>{w.name}</span>
                  <span className="tabular-nums text-muted">
                    {w.waiting} student{w.waiting === 1 ? '' : 's'} · {w.units} unit{w.units === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">Items students queued for because too few units were free. A sign to buy more.</p>
        </Panel>
      </div>

      <Panel title="Overdue loans" id="overdue-heading">
        {data.overdue.length === 0 ? (
          <p className="text-muted">Every confirmed loan is within its dates.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-medium">Item</th>
                  <th className="py-2 pr-3 font-medium">Student</th>
                  <th className="py-2 pr-3 font-medium">Due</th>
                  <th className="py-2 pr-3 text-right font-medium">Days late</th>
                  <th className="py-2 font-medium">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.overdue.map((loan) => (
                  <tr key={loan.id} data-testid="overdue-row" className="border-b border-line/60">
                    <td className="py-2 pr-3">
                      {loan.equipment?.name ?? 'Equipment'} · {loan.quantity}
                    </td>
                    <td className="py-2 pr-3">
                      {loan.user?.name ?? 'Student'}
                      <span className="block text-xs text-muted">{loan.user?.email}</span>
                    </td>
                    <td className="py-2 pr-3">{formatDate(loan.endDate)}</td>
                    <td className="py-2 pr-3 text-right font-semibold tabular-nums text-danger">{loan.daysOverdue}</td>
                    <td className="py-2">
                      <RemindButton loanId={loan.id} student={loan.user?.name ?? 'the student'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
