import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Resource } from '@/lib/types';
import { EquipmentManager } from '../equipment-manager';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const item = (over: Partial<Resource>): Resource => ({
  id: 'a'.repeat(24),
  name: 'Thermal Camera',
  description: null,
  category: 'Measurement',
  location: 'Lab 2',
  imageUrl: null,
  totalQuantity: 1,
  availableQuantity: 0,
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
});

const answer = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body, headers: new Headers() }) as Response;

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('EquipmentManager', () => {
  it('removing an item with active loans shows the API message in that row', async () => {
    fetchMock.mockResolvedValue(
      answer(409, { message: 'Cannot deactivate: 1 loan(s) are still pending or confirmed', code: 'HAS_ACTIVE_LOANS' }),
    );
    render(<EquipmentManager items={[item({})]} />);
    const row = screen.getByRole('listitem', { name: 'Thermal Camera' });
    expect(within(row).getByText(/1 on loan/)).toBeInTheDocument();

    await userEvent.click(within(row).getByRole('button', { name: 'Remove' }));
    await userEvent.click(within(row).getByRole('button', { name: 'Yes, remove' }));

    expect(await within(row).findByRole('alert')).toHaveTextContent('Cannot deactivate: 1 loan(s) are still pending or confirmed');
    expect(fetchMock).toHaveBeenCalledWith(`/api/staff/equipment/${'a'.repeat(24)}`, expect.objectContaining({ method: 'DELETE' }));
    expect(refresh).not.toHaveBeenCalled();
  });

  it('the add form checks fields before sending, then posts and refreshes the page', async () => {
    fetchMock.mockResolvedValue(answer(201, { data: { id: 'b'.repeat(24) } }));
    render(<EquipmentManager items={[]} />);
    const form = screen.getByRole('form', { name: 'Add an item' });

    await userEvent.click(within(form).getByRole('button', { name: 'Add item' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Name must be at least 2 characters.');
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.type(within(form).getByLabelText('Name'), 'Signal Probe');
    await userEvent.type(within(form).getByLabelText('Category'), 'Electronics');
    await userEvent.click(within(form).getByRole('button', { name: 'Add item' }));

    expect(await screen.findByText('Added Signal Probe.')).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Signal Probe', category: 'Electronics', totalQuantity: 1 });
    expect(refresh).toHaveBeenCalled();
  });
});
