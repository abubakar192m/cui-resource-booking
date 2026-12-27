'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { MY_LOANS_KEY } from '@/app/dashboard/loans-shared';

export interface LiveStock {
  available: number;
  total: number;
}

interface LiveState {
  stock: Record<string, LiveStock>;
  connected: boolean;
}

const LiveContext = createContext<LiveState>({ stock: {}, connected: false });

export const useLiveStock = (id?: string): LiveStock | undefined => {
  const { stock } = useContext(LiveContext);
  return id ? stock[id] : undefined;
};

export const useLiveConnected = () => useContext(LiveContext).connected;

interface AvailabilityEvent {
  equipmentId: string;
  availableQuantity: number;
  totalQuantity: number;
}

async function fetchTicket(): Promise<string | null> {
  try {
    const res = await fetch('/api/socket-ticket', { method: 'POST', cache: 'no-store' });
    if (!res.ok) return null;
    return ((await res.json()) as { ticket?: string }).ticket ?? null;
  } catch {
    return null;
  }
}

const MAX_RETRIES = 3;

// Live updates are an extra: without a socket URL, or if the socket fails, every page still
// shows the data it was rendered with, and the loan list still refetches on its own.
export function LiveUpdatesProvider({ url, children }: { url?: string; children: React.ReactNode }) {
  const [state, setState] = useState<LiveState>({ stock: {}, connected: false });
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const userKey = status === 'loading' ? null : (session?.user?.id ?? 'guest');

  // Read through refs so a page change does not reconnect the socket.
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    if (!url || userKey === null) return;
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const socket: Socket = io(url, {
      // Called again on every reconnect, so each attempt gets a fresh 60 s ticket.
      auth: (cb) => {
        void fetchTicket().then((ticket) => cb(ticket ? { ticket } : {}));
      },
      transports: ['websocket'],
      reconnectionAttempts: 5,
    });

    const onLoanChange = () => {
      void queryClient.invalidateQueries({ queryKey: MY_LOANS_KEY });
      if (pathRef.current?.startsWith('/staff')) routerRef.current.refresh();
    };

    socket.on('connect', () => {
      retries = 0;
      setState((s) => ({ ...s, connected: true }));
    });
    socket.on('disconnect', () => setState((s) => ({ ...s, connected: false })));
    // A refused handshake (e.g. the API was asleep when the ticket was asked for) is not retried
    // by Socket.IO itself; try a few more times, then stay quiet.
    socket.on('connect_error', () => {
      setState((s) => ({ ...s, connected: false }));
      if (!socket.active && retries < MAX_RETRIES) {
        retries += 1;
        retryTimer = setTimeout(() => socket.connect(), 5000 * retries);
      }
    });
    socket.on('availability:changed', (e: AvailabilityEvent) => {
      setState((s) => ({
        ...s,
        stock: { ...s.stock, [e.equipmentId]: { available: e.availableQuantity, total: e.totalQuantity } },
      }));
    });
    socket.on('loan:updated', onLoanChange);
    socket.on('loan:created', onLoanChange);

    return () => {
      clearTimeout(retryTimer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [url, userKey, queryClient]);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}
