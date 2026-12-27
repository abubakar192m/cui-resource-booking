'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { MY_LOANS_KEY, MY_WAITLIST_KEY } from '@/app/dashboard/loans-shared';

export interface LiveStock {
  available: number;
  total: number;
}

// A message pushed to this user only (their waitlist turn, a reminder from staff).
export interface LiveNotice {
  id: string;
  tone: 'good' | 'warn';
  title: string;
  body: string;
  href: string;
  action: string;
}

interface LiveState {
  stock: Record<string, LiveStock>;
  connected: boolean;
  notices: LiveNotice[];
}

const LiveContext = createContext<LiveState>({ stock: {}, connected: false, notices: [] });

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

interface WaitlistEvent {
  equipmentId: string;
  equipmentName: string;
  quantity: number;
  availableQuantity: number;
  at: string;
}

interface ReminderEvent {
  loanId: string;
  equipmentName: string;
  daysOverdue: number;
  at: string;
}

const MAX_NOTICES = 4;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const waitlistNotice = (e: WaitlistEvent): LiveNotice => ({
  id: `waitlist-${e.equipmentId}-${e.at}`,
  tone: 'good',
  title: `${e.equipmentName} is free again`,
  body: `${plural(e.availableQuantity, 'unit')} free now and you are next in line for ${e.quantity}. Request it before someone else does.`,
  href: `/dashboard?resource=${e.equipmentId}#new-loan`,
  action: 'Request it now',
});

export const reminderNotice = (e: ReminderEvent): LiveNotice => ({
  id: `reminder-${e.loanId}-${e.at}`,
  tone: 'warn',
  title: `${e.equipmentName} is ${plural(e.daysOverdue, 'day')} overdue`,
  body: 'Lab staff asked you to bring it back to the desk.',
  href: '/dashboard',
  action: 'See my loans',
});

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
  const [state, setState] = useState<LiveState>({ stock: {}, connected: false, notices: [] });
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
      const notify = (notice: LiveNotice) =>
        setState((s) => ({ ...s, notices: [notice, ...s.notices].slice(0, MAX_NOTICES) }));
      sock.on('waitlist:available', (e: WaitlistEvent) => {
        void queryClient.invalidateQueries({ queryKey: MY_WAITLIST_KEY });
        notify(waitlistNotice(e));
      });
      sock.on('loan:reminder', (e: ReminderEvent) => {
        void queryClient.invalidateQueries({ queryKey: MY_LOANS_KEY });
        notify(reminderNotice(e));
      });
      socket = sock;
    });

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, [url, userKey, queryClient]);

  const dismiss = useCallback(
    (id: string) => setState((s) => ({ ...s, notices: s.notices.filter((n) => n.id !== id) })),
    [],
  );

  return (
    <LiveContext.Provider value={state}>
      {children}
      <LiveNotices notices={state.notices} onDismiss={dismiss} />
    </LiveContext.Provider>
  );
}

// Stays until dismissed or followed, so a notice is never gone before it was read.
export function LiveNotices({ notices, onDismiss }: { notices: LiveNotice[]; onDismiss: (id: string) => void }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {notices.map((n) => (
        <div
          key={n.id}
          role="status"
          data-testid="live-notice"
          className={`pointer-events-auto flex flex-col gap-2 rounded-lg border p-4 shadow-lg ${
            n.tone === 'good' ? 'border-accent/40 bg-accent-soft' : 'border-warn/40 bg-warn-soft'
          }`}
        >
          <p className={`font-semibold ${n.tone === 'good' ? 'text-accent-strong' : 'text-warn'}`}>{n.title}</p>
          <p className="text-sm">{n.body}</p>
          <div className="flex gap-2">
            <Link
              href={n.href}
              onClick={() => onDismiss(n.id)}
              className="rounded-md bg-accent px-3 py-1 text-sm font-medium text-white hover:bg-accent-strong"
            >
              {n.action}
            </Link>
            <button
              type="button"
              onClick={() => onDismiss(n.id)}
              className="rounded-md border border-line bg-card px-3 py-1 text-sm hover:bg-paper"
            >
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
