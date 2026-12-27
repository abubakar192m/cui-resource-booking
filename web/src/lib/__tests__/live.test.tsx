import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import { AvailabilityBadge } from '@/components/availability-badge';
import { LiveUpdatesProvider } from '@/lib/live';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn() }),
  usePathname: () => '/resources',
}));

// A fake socket that records the handlers, so the test can play events from the API.
const handlers: Record<string, (payload?: unknown) => void> = {};
interface FakeSocket {
  on: jest.Mock;
  removeAllListeners: jest.Mock;
  disconnect: jest.Mock;
  connect: jest.Mock;
  active: boolean;
}
const fakeSocket: FakeSocket = {
  on: jest.fn((event: string, fn: (payload?: unknown) => void): FakeSocket => {
    handlers[event] = fn;
    return fakeSocket;
  }),
  removeAllListeners: jest.fn(),
  disconnect: jest.fn(),
  connect: jest.fn(),
  active: true,
};
jest.mock('socket.io-client', () => ({ io: jest.fn(() => fakeSocket) }));
const mockedIo = io as jest.MockedFunction<typeof io>;

function renderLive(url?: string) {
  const queryClient = new QueryClient();
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <LiveUpdatesProvider url={url}>
        <AvailabilityBadge id="eq1" available={3} total={3} />
        <AvailabilityBadge id="eq2" available={5} total={5} />
      </LiveUpdatesProvider>
    </QueryClientProvider>,
  );
  return { invalidate };
}

beforeEach(() => {
  mockedIo.mockClear();
  for (const key of Object.keys(handlers)) delete handlers[key];
});

describe('live updates', () => {
  it('an availability:changed event updates only the badge of that item', async () => {
    renderLive('http://api.test');
    await waitFor(() => expect(handlers['availability:changed']).toBeDefined());
    expect(mockedIo).toHaveBeenCalledWith('http://api.test', expect.objectContaining({ transports: ['websocket'] }));
    expect(screen.getByText('3 of 3 available')).toBeInTheDocument();

    act(() => handlers['availability:changed']({ equipmentId: 'eq1', availableQuantity: 0, totalQuantity: 3 }));

    expect(screen.getByText('0 of 3 available')).toBeInTheDocument();
    expect(screen.getByText('All lent out')).toBeInTheDocument();
    expect(screen.getByText('5 of 5 available')).toBeInTheDocument();
  });

  it('a loan event refetches the student\'s loan list', async () => {
    const { invalidate } = renderLive('http://api.test');
    await waitFor(() => expect(handlers['loan:updated']).toBeDefined());
    act(() => handlers['loan:updated']({ loanId: 'l1', status: 'confirmed' }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['bookings', 'mine'] });
  });

  it('without a socket URL nothing connects and the rendered numbers stay', async () => {
    renderLive(undefined);
    await new Promise((r) => setTimeout(r, 20));
    expect(mockedIo).not.toHaveBeenCalled();
    expect(screen.getByText('3 of 3 available')).toBeInTheDocument();
  });
});
