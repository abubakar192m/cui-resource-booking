'use client';

import { useLiveConnected } from '@/lib/live';

// Says when availability is updating live; shows nothing when there is no socket.
export function LiveStatus() {
  const connected = useLiveConnected();
  if (!connected) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 text-accent-strong" data-testid="live-status">
      <span aria-hidden="true">●</span> Live updates on
    </span>
  );
}
