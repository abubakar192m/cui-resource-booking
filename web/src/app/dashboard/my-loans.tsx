'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatDate } from '@/lib/format';
import { requestJson } from '@/lib/http';
import type { Loan } from '@/lib/types';
import { LoanRequestForm } from './loan-request-form';
import { MY_LOANS_KEY, STATUS_TEXT, type ListedLoan, type ResourceOption } from './loans-shared';
import { MyWaitlist } from './waitlist';

export type { ResourceOption } from './loans-shared';

const fetchMyLoans = () =>
  requestJson<{ data: Loan[] }>('/api/bookings').then((res) => res.data as ListedLoan[]);

export function MyLoans({
  resources,
  initialResourceId,
}: {
  resources: ResourceOption[];
  initialResourceId: string;
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="loans-heading" className="flex flex-col gap-3">
        <h2 id="loans-heading" className="text-lg font-semibold">
          Your requests
        </h2>
        <LoanList />
      </section>
      <div className="flex flex-col gap-6">
        <div id="new-loan" className="scroll-mt-6">
          <LoanRequestForm resources={resources} initialResourceId={initialResourceId} />
        </div>
        <MyWaitlist />
      </div>
    </div>
  );
}

export function LoanList() {
  const query = useQuery({ queryKey: MY_LOANS_KEY, queryFn: fetchMyLoans });

  if (query.isPending) {
    return (
      <ul aria-busy="true" aria-label="Loading your loans" className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-20 animate-pulse rounded-lg border border-line bg-card" />
        ))}
      </ul>
    );
  }

  if (query.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4">
        <p className="text-danger">Your loans could not be loaded: {query.error.message}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="rounded-md border border-line bg-card px-3 py-1.5 font-medium hover:bg-paper disabled:opacity-60"
        >
          {query.isFetching ? 'Retrying…' : 'Retry'}
        </button>
      </div>
    );
  }

  if (query.data.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line bg-card p-6 text-center text-muted">
        You have no loans yet. Choose an item in the form to send your first request.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {query.data.map((loan) => (
        <LoanRow key={loan.id} loan={loan} />
      ))}
    </ul>
  );
}

function LoanRow({ loan }: { loan: ListedLoan }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // Optimistic: the row shows "Cancelled" at once; if the API refuses (e.g. staff completed the
  // loan meanwhile, 409), the saved list comes back and the API's message appears in the row.
  const cancel = useMutation({
    mutationFn: () =>
      requestJson<{ data: Loan }>(`/api/bookings/${loan.id}/cancel`, { method: 'PATCH' }),
    onMutate: async () => {
      setError(null);
      await queryClient.cancelQueries({ queryKey: MY_LOANS_KEY });
      const previous = queryClient.getQueryData<ListedLoan[]>(MY_LOANS_KEY);
      queryClient.setQueryData<ListedLoan[]>(MY_LOANS_KEY, (old = []) =>
        old.map((l) => (l.id === loan.id ? { ...l, status: 'cancelled' } : l)),
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      queryClient.setQueryData(MY_LOANS_KEY, context?.previous);
      setError(err.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: MY_LOANS_KEY });
      router.refresh();
    },
  });
  const canCancel = !loan.saving && (loan.status === 'pending' || loan.status === 'confirmed');

  return (
    <li
      aria-busy={loan.saving || undefined}
      className={`flex flex-col gap-2 rounded-lg border border-line bg-card p-4 ${loan.saving ? 'opacity-70' : ''}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{loan.equipment?.name ?? 'Equipment'}</p>
          <p className="text-sm text-muted">
            {loan.quantity} unit{loan.quantity === 1 ? '' : 's'} · {formatDate(loan.startDate)} to{' '}
            {formatDate(loan.endDate)}
          </p>
        </div>
        {/* An overdue loan replaces "ready to collect" with what the student must do now. */}
        {loan.overdue && loan.status === 'confirmed' ? (
          <span className="rounded-full border border-danger/40 bg-danger-soft px-2 py-0.5 text-sm font-medium text-danger">
            Overdue: please return
          </span>
        ) : (
          <span className="rounded-full border border-line px-2 py-0.5 text-sm">
            {loan.saving ? 'Saving…' : STATUS_TEXT[loan.status]}
          </span>
        )}
      </div>
      {loan.purpose && <p className="text-sm text-muted">{loan.purpose}</p>}
      {canCancel && (
        <div className="flex flex-wrap gap-2">
          {/* A plain link: the Route Handler answers with a .ics file the browser downloads. */}
          <a
            href={`/api/bookings/${loan.id}/calendar`}
            download
            className="rounded-md border border-line px-3 py-1 text-sm hover:bg-paper"
          >
            Add return date to calendar
          </a>
          <button
            type="button"
            onClick={() => cancel.mutate()}
            disabled={cancel.isPending}
            className="rounded-md border border-line px-3 py-1 text-sm hover:bg-paper disabled:opacity-60"
          >
            {cancel.isPending ? 'Cancelling…' : 'Cancel request'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
