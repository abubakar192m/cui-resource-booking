import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Loan } from '@/lib/types';
import { LoanRequestForm } from '../loan-request-form';
import { MY_LOANS_KEY, type ListedLoan, type ResourceOption } from '../loans-shared';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

const CAMERA: ResourceOption = {
  id: '6b303ed002a532a24937ed34',
  name: 'Thermal Camera',
  category: 'Imaging',
  location: 'Physics Lab',
  availableQuantity: 1,
  totalQuantity: 1,
};

const EXISTING: Loan = {
  id: '6b303ed002a532a24937ed99',
  userId: 'u1',
  equipmentId: CAMERA.id,
  quantity: 1,
  status: 'confirmed',
  startDate: '2026-12-20T00:00:00.000Z',
  endDate: '2026-12-27T00:00:00.000Z',
  purpose: null,
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
};

// A minimal stand-in for the fetch Response the form reads.
const fakeResponse = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  headers: new Map<string, string>(),
});

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData<ListedLoan[]>(MY_LOANS_KEY, [EXISTING]);
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={queryClient}>
      <LoanRequestForm resources={[CAMERA]} />
    </QueryClientProvider>,
  );
  return { queryClient, user };
}

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('LoanRequestForm', () => {
  it('shows a validation message for empty input and sends no request', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose an item to borrow.');

    await user.selectOptions(screen.getByLabelText('Item'), CAMERA.id);
    await user.clear(screen.getByLabelText('Quantity'));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Quantity must be a whole number from 1 to 50.');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('adds the loan at once, then on 409 rolls it back and shows the API message', async () => {
    const { queryClient, user } = setup();
    // Held open so the optimistic state can be checked before the API answers.
    let answer!: (value: unknown) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    await user.selectOptions(screen.getByLabelText('Item'), CAMERA.id);
    await user.clear(screen.getByLabelText('Quantity'));
    await user.type(screen.getByLabelText('Quantity'), '2');
    await user.type(screen.getByLabelText(/Purpose/), 'Heat survey');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(queryClient.getQueryData<ListedLoan[]>(MY_LOANS_KEY)).toHaveLength(2));
    const optimistic = queryClient.getQueryData<ListedLoan[]>(MY_LOANS_KEY)![0];
    expect(optimistic).toMatchObject({ saving: true, quantity: 2, status: 'pending', equipmentId: CAMERA.id });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ resourceId: CAMERA.id, quantity: 2, purpose: 'Heat survey' }),
      }),
    );

    // The text comes from the API body, not from the form.
    const apiMessage = 'Not enough units left';
    answer(fakeResponse(409, { message: apiMessage, code: 'NOT_ENOUGH_UNITS' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(apiMessage);
    expect(queryClient.getQueryData<ListedLoan[]>(MY_LOANS_KEY)).toEqual([EXISTING]);
    // What the student typed is still there.
    expect(screen.getByLabelText('Quantity')).toHaveValue(2);
    expect(screen.getByLabelText(/Purpose/)).toHaveValue('Heat survey');
    expect(screen.getByLabelText('Item')).toHaveValue(CAMERA.id);
  });

  it('shows whatever message the API sends, for any refusal', async () => {
    const { user } = setup();
    fetchMock.mockResolvedValue(fakeResponse(422, { message: 'End date must be after the start date' }));
    await user.selectOptions(screen.getByLabelText('Item'), CAMERA.id);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('End date must be after the start date');
  });

  it('confirms a saved request and clears the form', async () => {
    const { user } = setup();
    fetchMock.mockResolvedValue(fakeResponse(201, { success: true, data: { ...EXISTING, id: 'new' } }));
    await user.selectOptions(screen.getByLabelText('Item'), CAMERA.id);
    await user.type(screen.getByLabelText(/Purpose/), 'Lab 2');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Request sent.');
    expect(screen.getByLabelText(/Purpose/)).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
