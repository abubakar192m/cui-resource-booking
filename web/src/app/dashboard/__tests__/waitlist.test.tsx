import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WaitlistEntry } from '@/lib/types';
import { LoanRequestForm } from '../loan-request-form';
import { MY_LOANS_KEY, MY_WAITLIST_KEY, type ResourceOption } from '../loans-shared';
import { MyWaitlist, ordinal } from '../waitlist';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

const CAMERA: ResourceOption = {
  id: '6b303ed002a532a24937ed34',
  name: 'Thermal Camera',
  category: 'Measurement',
  location: 'Physics Lab',
  availableQuantity: 0,
  totalQuantity: 1,
};

const ENTRY: WaitlistEntry = {
  id: 'w1',
  userId: 'u1',
  equipmentId: CAMERA.id,
  quantity: 1,
  position: 2,
  notifiedAt: null,
  createdAt: '2026-12-20T00:00:00.000Z',
  equipment: { id: CAMERA.id, name: 'Thermal Camera', category: 'Measurement', availableQuantity: 0, totalQuantity: 1 },
};

const fakeResponse = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  headers: new Map<string, string>(),
});

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

function renderWith(ui: React.ReactNode, seed?: (qc: QueryClient) => void) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  seed?.(queryClient);
  render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  return { queryClient, user: userEvent.setup() };
}

describe('waitlist', () => {
  it('after "Not enough units left" the form offers the waitlist, and joining shows the place in line', async () => {
    const { user } = renderWith(<LoanRequestForm resources={[CAMERA]} initialResourceId={CAMERA.id} />, (qc) =>
      qc.setQueryData(MY_LOANS_KEY, []),
    );
    fetchMock
      .mockResolvedValueOnce(fakeResponse(409, { message: 'Not enough units left', code: 'NOT_ENOUGH_UNITS' }))
      .mockResolvedValueOnce(fakeResponse(200, { success: true, data: { ...ENTRY, position: 1 } }))
      .mockResolvedValue(fakeResponse(200, { success: true, data: [] }));

    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough units left');

    await user.click(screen.getByRole('button', { name: 'Join the waitlist for 1 unit' }));
    expect(await screen.findByText(/You are 1st in line for Thermal Camera/)).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/waitlist');
    expect(JSON.parse(init.body)).toEqual({ resourceId: CAMERA.id, quantity: 1 });
  });

  it('other errors do not offer the waitlist', async () => {
    const { user } = renderWith(<LoanRequestForm resources={[CAMERA]} initialResourceId={CAMERA.id} />);
    fetchMock.mockResolvedValue(fakeResponse(503, { message: 'The equipment service is not responding.' }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Join the waitlist/ })).not.toBeInTheDocument();
  });

  it('lists the places, and leaving is optimistic with a rollback when refused', async () => {
    fetchMock.mockResolvedValueOnce(fakeResponse(200, { success: true, data: [ENTRY] }));
    const { user, queryClient } = renderWith(<MyWaitlist />);
    expect(await screen.findByText('2nd in line')).toBeInTheDocument();

    let refuse: (v: unknown) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (refuse = resolve)));
    fetchMock.mockResolvedValue(fakeResponse(200, { success: true, data: [ENTRY] }));
    await user.click(screen.getByRole('button', { name: 'Leave the waitlist' }));
    await waitFor(() => expect(screen.queryByTestId('waitlist-row')).not.toBeInTheDocument());

    refuse(fakeResponse(404, { message: 'You are not on the waitlist for this item', code: 'NOT_FOUND' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Thermal Camera: You are not on the waitlist for this item');
    expect(queryClient.getQueryData(MY_WAITLIST_KEY)).toEqual([ENTRY]);
  });

  it('a notified entry with enough free units says it is the student’s turn', async () => {
    fetchMock.mockResolvedValue(
      fakeResponse(200, {
        success: true,
        data: [{ ...ENTRY, position: 1, notifiedAt: '2026-12-21T00:00:00.000Z', equipment: { ...ENTRY.equipment, availableQuantity: 1 } }],
      }),
    );
    renderWith(<MyWaitlist />);
    expect(await screen.findByText('Your turn')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request it' })).toHaveAttribute('href', `/dashboard?resource=${CAMERA.id}#new-loan`);
  });

  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st',
    ]);
  });
});
