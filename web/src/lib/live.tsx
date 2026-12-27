'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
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
    let socket: Socket | undefined;
    let stopped = false;

    // Loaded only when live updates are on, so pages without them ship less JavaScript.
    void import('socket.io-client').then(({ io }) => {
      if (stopped) return;
      const sock = io(url, {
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

      sock.on('connect', () => {
        retries = 0;
        setState((s) => ({ ...s, connected: true }));
      });
      sock.on('disconnect', () => setState((s) => ({ ...s, connected: false })));
      // A refused handshake (e.g. the API was asleep when the ticket was asked for) is not retried
      // by Socket.IO itself; try a few more times, then stay quiet.
      sock.on('connect_error', () => {
        setState((s) => ({ ...s, connected: false }));
        if (!sock.active && retries < MAX_RETRIES) {
          retries += 1;
          retryTimer = setTimeout(() => sock.connect(), 5000 * retries);
        }
      });
      sock.on('availability:changed', (e: AvailabilityEvent) => {
        setState((s) => ({
          ...s,
          stock: { ...s.stock, [e.equipmentId]: { available: e.availableQuantity, total: e.totalQuantity } },
        }));
      });
      sock.on('loan:updated', onLoanChange);
      sock.on('loan:created', onLoanChange);
      socket = sock;
    });

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, [url, userKey, queryClient]);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}
