'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { requestJson } from '@/lib/http';
import type { LoanStatus } from '@/lib/types';

// Forward moves only, as the API allows them.
const ACTIONS: Record<LoanStatus, { to: LoanStatus; label: string }[]> = {
  pending: [
    { to: 'confirmed', label: 'Confirm' },
    { to: 'cancelled', label: 'Cancel' },
  ],
  confirmed: [
    { to: 'completed', label: 'Mark returned' },
    { to: 'cancelled', label: 'Cancel' },
  ],
  completed: [],
  cancelled: [],
};

export function StatusControls({ loanId, status }: { loanId: string; status: LoanStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState<LoanStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const actions = ACTIONS[status];

  if (actions.length === 0) return <p className="text-sm text-muted">No further steps.</p>;

  async function change(to: LoanStatus) {
    setBusy(to);
    setError(null);
    try {
      await requestJson(`/api/staff/bookings/${loanId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: to }),
      });
      startTransition(() => router.refresh());
    } catch (err) {
      // For example 409 when someone else already moved this loan.
      setError(err instanceof Error ? err.message : 'The change could not be saved.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 md:items-end">
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <button
            key={a.to}
            type="button"
            disabled={busy !== null}
            onClick={() => void change(a.to)}
            className={
              a.to === 'cancelled'
                ? 'rounded-md border border-line px-3 py-1.5 text-sm hover:bg-paper disabled:opacity-60'
                : 'rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-60'
            }
          >
            {busy === a.to ? 'Saving…' : a.label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
