'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { AvailabilityBadge } from '@/components/availability-badge';
import { HttpError, requestJson } from '@/lib/http';
import type { Loan } from '@/lib/types';
import { MY_LOANS_KEY, MY_WAITLIST_KEY, type ListedLoan, type ResourceOption } from './loans-shared';
import { JoinWaitlist } from './waitlist';

const DAY_MS = 86_400_000;

interface LoanInput {
  resourceId: string;
  quantity: number;
  purpose: string;
}

export function LoanRequestForm({
  resources,
  initialResourceId = '',
}: {
  resources: ResourceOption[];
  initialResourceId?: string;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const ids = useId();
  const [resourceId, setResourceId] = useState(initialResourceId);
  const [quantity, setQuantity] = useState('1');
  const [purpose, setPurpose] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Set after "Not enough units left", so the student can queue for exactly what they asked.
  const [waitFor, setWaitFor] = useState<{ resourceId: string; quantity: number; name: string } | null>(null);
  const selected = resources.find((r) => r.id === resourceId);

  const mutation = useMutation({
    mutationFn: (input: LoanInput) =>
      requestJson<{ data: Loan }>('/api/bookings', { method: 'POST', body: JSON.stringify(input) }),

    // Show the loan at once, marked "Saving", and keep the list as it was for a rollback.
    onMutate: async (input) => {
      setError(null);
      setNotice(null);
      setWaitFor(null);
      await queryClient.cancelQueries({ queryKey: MY_LOANS_KEY });
      const previous = queryClient.getQueryData<ListedLoan[]>(MY_LOANS_KEY);
      const item = resources.find((r) => r.id === input.resourceId);
      const now = new Date();
      const optimistic: ListedLoan = {
        id: `temp-${now.getTime()}`,
        userId: '',
        equipmentId: input.resourceId,
        quantity: input.quantity,
        status: 'pending',
        startDate: now.toISOString(),
        endDate: new Date(now.getTime() + 7 * DAY_MS).toISOString(),
        purpose: input.purpose || null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        equipment: item && {
          id: item.id,
          name: item.name,
          category: item.category,
          imageUrl: null,
          location: item.location,
        },
        saving: true,
      };
      queryClient.setQueryData<ListedLoan[]>(MY_LOANS_KEY, (old = []) => [optimistic, ...old]);
      return { previous };
    },

    // Put the list back exactly as it was and show the API's own message. The form keeps
    // what the user typed.
    onError: (err, input, context) => {
      queryClient.setQueryData(MY_LOANS_KEY, context?.previous);
      setError(err instanceof Error ? err.message : 'The request could not be sent.');
      if (err instanceof HttpError && err.code === 'NOT_ENOUGH_UNITS') {
        const item = resources.find((r) => r.id === input.resourceId);
        setWaitFor({ resourceId: input.resourceId, quantity: input.quantity, name: item?.name ?? 'this item' });
      }
    },

    onSuccess: () => {
      setNotice('Request sent. Lab staff will confirm it.');
      setQuantity('1');
      setPurpose('');
    },

    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: MY_LOANS_KEY });
      // A new loan for an item gives up the place in its queue.
      void queryClient.invalidateQueries({ queryKey: MY_WAITLIST_KEY });
      // Refresh the server-rendered free-unit counts in the item list.
      router.refresh();
    },
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const qty = Number(quantity);
    if (!resourceId) return setError('Choose an item to borrow.');
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      return setError('Quantity must be a whole number from 1 to 50.');
    }
    mutation.mutate({ resourceId, quantity: qty, purpose: purpose.trim() });
  }

  const errorId = `${ids}-error`;
  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${ids}-title`}
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <h2 id={`${ids}-title`} className="text-lg font-semibold">
        Request a loan
      </h2>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-item`} className="text-sm font-medium">
          Item
        </label>
        <select
          id={`${ids}-item`}
          name="resourceId"
          value={resourceId}
          onChange={(e) => {
            setResourceId(e.target.value);
            setWaitFor(null);
          }}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          className="rounded-md border border-line bg-card px-3 py-2"
        >
          <option value="">Choose an item…</option>
          {resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.availableQuantity} of {r.totalQuantity} free)
            </option>
          ))}
        </select>
        {selected && (
          <AvailabilityBadge id={selected.id} available={selected.availableQuantity} total={selected.totalQuantity} />
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-qty`} className="text-sm font-medium">
          Quantity
        </label>
        <input
          id={`${ids}-qty`}
          name="quantity"
          type="number"
          inputMode="numeric"
          min={1}
          max={50}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          className="w-28 rounded-md border border-line px-3 py-2"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-purpose`} className="text-sm font-medium">
          Purpose <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={`${ids}-purpose`}
          name="purpose"
          maxLength={500}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="e.g. Signals lab, week 6"
          className="rounded-md border border-line px-3 py-2"
        />
        <p className="text-xs text-muted">Loans start today and run for 7 days.</p>
      </div>

      {error && (
        <p id={errorId} role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {waitFor && <JoinWaitlist key={`${waitFor.resourceId}:${waitFor.quantity}`} {...waitFor} />}
      {notice && !error && (
        <p role="status" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-accent-strong">
          {notice}
        </p>
      )}

      <button
        type="submit"
        disabled={mutation.isPending}
        className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-60"
      >
        {mutation.isPending ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}
