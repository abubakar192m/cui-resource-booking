'use client';

import { useState } from 'react';
import { requestJson } from '@/lib/http';

// Sends the student a live reminder; the button then says when it was sent.
export function RemindButton({ loanId, student }: { loanId: string; student: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function remind() {
    setState('sending');
    setError(null);
    try {
      await requestJson(`/api/staff/bookings/${loanId}/remind`, { method: 'POST' });
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The reminder could not be sent.');
      setState('idle');
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void remind()}
        disabled={state !== 'idle'}
        aria-label={`Remind ${student}`}
        className="rounded-md border border-line bg-card px-3 py-1 text-sm hover:bg-paper disabled:opacity-60"
      >
        {state === 'sending' ? 'Sending…' : state === 'sent' ? 'Reminder sent' : 'Remind'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
