import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Loan } from '@/lib/types';
import { LoanList } from '../my-loans';
import { MY_LOANS_KEY } from '../loans-shared';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

const LOAN: Loan = {
  id: 'c'.repeat(24),
  userId: 'u1',
  equipmentId: 'e'.repeat(24),
  quantity: 1,
  status: 'pending',
  startDate: '2026-12-20T00:00:00.000Z',
  endDate: '2026-12-27T00:00:00.000Z',
  purpose: 'Signals lab',
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
  equipment: { id: 'e'.repeat(24), name: 'Digital Oscilloscope' } as Loan['equipment'],
};

const fakeResponse = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body, headers: new Headers() }) as Response;

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(MY_LOANS_KEY, [LOAN]);
  render(
    <QueryClientProvider client={queryClient}>
      <LoanList />
    </QueryClientProvider>,
  );
  return queryClient;
}

describe('cancel button (optimistic)', () => {
  it('shows Cancelled at once, then rolls back with the API message on 409', async () => {
    let answer!: (r: Response) => void;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? new Promise<Response>((resolve) => (answer = resolve))
        : Promise.resolve(fakeResponse(200, { data: [LOAN] })),
    );
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel request' }));

    // Before the API answers.
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument();

    answer(fakeResponse(409, { message: 'Loan cannot move from completed to cancelled', code: 'INVALID_TRANSITION' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Loan cannot move from completed to cancelled');
    expect(screen.getByText('Waiting for staff')).toBeInTheDocument();
  });
});
