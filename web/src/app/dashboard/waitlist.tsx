'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { formatDate } from '@/lib/format';
import { requestJson } from '@/lib/http';
import type { WaitlistEntry } from '@/lib/types';
import { MY_WAITLIST_KEY } from './loans-shared';

const fetchWaitlist = () =>
  requestJson<{ data: WaitlistEntry[] }>('/api/waitlist').then((res) => res.data);

const SUFFIX: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' };
export const ordinal = (n: number) => {
  const tens = n % 100;
  return `${n}${tens >= 11 && tens <= 13 ? 'th' : (SUFFIX[n % 10] ?? 'th')}`;
};

// Offered after "Not enough units left": queue for the units instead of trying again by hand.
export function JoinWaitlist({ resourceId, quantity, name }: { resourceId: string; quantity: number; name: string }) {
  const queryClient = useQueryClient();
  const join = useMutation({
    mutationFn: () =>
      requestJson<{ data: WaitlistEntry }>('/api/waitlist', {
        method: 'POST',
        body: JSON.stringify({ resourceId, quantity }),
      }).then((res) => res.data),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: MY_WAITLIST_KEY }),
  });

  if (join.isSuccess) {
    return (
      <p role="status" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-accent-strong">
        You are {ordinal(join.data.position)} in line for {name}. You will be told here as soon as{' '}
        {quantity === 1 ? 'a unit comes' : `${quantity} units come`} back.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => join.mutate()}
        disabled={join.isPending}
        className="rounded-md border border-accent px-4 py-2 font-medium text-accent-strong hover:bg-accent-soft disabled:opacity-60"
      >
        {join.isPending ? 'Joining…' : `Join the waitlist for ${quantity === 1 ? '1 unit' : `${quantity} units`}`}
      </button>
      {join.isError && (
        <p role="alert" className="text-sm text-danger">
          {join.error.message}
        </p>
      )}
    </div>
  );
}

export function MyWaitlist() {
  const query = useQuery({ queryKey: MY_WAITLIST_KEY, queryFn: fetchWaitlist });
  const queryClient = useQueryClient();
  // Kept here, not in the row: a refused leave puts the row back as a new element.
  const [error, setError] = useState<string | null>(null);
  const leave = useMutation({
    mutationFn: (entry: WaitlistEntry) => requestJson(`/api/waitlist/${entry.equipmentId}`, { method: 'DELETE' }),
    // Optimistic, like cancelling a loan: the row goes at once and comes back if refused.
    onMutate: async (entry) => {
      setError(null);
      await queryClient.cancelQueries({ queryKey: MY_WAITLIST_KEY });
      const previous = queryClient.getQueryData<WaitlistEntry[]>(MY_WAITLIST_KEY);
      queryClient.setQueryData<WaitlistEntry[]>(MY_WAITLIST_KEY, (old = []) => old.filter((e) => e.id !== entry.id));
      return { previous };
    },
    onError: (err, entry, context) => {
      queryClient.setQueryData(MY_WAITLIST_KEY, context?.previous);
      setError(`${entry.equipment?.name ?? 'Equipment'}: ${err.message}`);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: MY_WAITLIST_KEY }),
  });

  // Nothing to show until there is a place in a queue: the panel stays out of the way.
  if (query.isPending || (query.isSuccess && query.data.length === 0)) return null;
  if (query.isError) {
    return (
      <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
        Your waitlist could not be loaded: {query.error.message}
      </p>
    );
  }

  return (
    <section aria-labelledby="waitlist-heading" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5">
      <h2 id="waitlist-heading" className="text-lg font-semibold">
        Waiting for
      </h2>
      <ul className="flex flex-col gap-3">
        {query.data.map((entry) => (
          <WaitlistRow
            key={entry.id}
            entry={entry}
            leaving={leave.isPending && leave.variables?.id === entry.id}
            onLeave={() => leave.mutate(entry)}
          />
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function WaitlistRow({ entry, leaving, onLeave }: { entry: WaitlistEntry; leaving: boolean; onLeave: () => void }) {
  const name = entry.equipment?.name ?? 'Equipment';
  const free = entry.equipment?.availableQuantity ?? 0;
  const ready = Boolean(entry.notifiedAt) && free >= entry.quantity;

  return (
    <li data-testid="waitlist-row" className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{name}</p>
          <p className="text-sm text-muted">
            {entry.quantity} unit{entry.quantity === 1 ? '' : 's'} · joined {formatDate(entry.createdAt)}
          </p>
        </div>
        <span className="rounded-full border border-line px-2 py-0.5 text-sm">
          {ready ? 'Your turn' : `${ordinal(entry.position)} in line`}
        </span>
      </div>
      {ready && (
        <p className="text-sm text-accent-strong">
          {free} free now.{' '}
          <Link href={`/dashboard?resource=${entry.equipmentId}#new-loan`} className="font-medium underline">
            Request it
          </Link>
        </p>
      )}
      <div>
        <button
          type="button"
          onClick={onLeave}
          disabled={leaving}
          className="rounded-md border border-line px-3 py-1 text-sm hover:bg-paper disabled:opacity-60"
        >
          {leaving ? 'Leaving…' : 'Leave the waitlist'}
        </button>
      </div>
    </li>
  );
}
