import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { StockBar } from '@/components/equipment/StockBar';
import { LoanStatusBadge } from '@/components/loans/LoanStatusBadge';
import { AuthContext } from '@/context/AuthContext';
import { pulseBus } from '@/lib/pulseBus';
import { RoleRoute } from '@/routes/RoleRoute';

describe('LoanStatusBadge', () => {
  it.each([
    ['pending', 'Pending', 'amber'],
    ['confirmed', 'Confirmed', 'blue'],
    ['completed', 'Completed', 'slate'],
    ['cancelled', 'Cancelled', 'rose'],
  ])('renders %s with label "%s" and %s colouring', (status, label, color) => {
    render(<LoanStatusBadge status={status} />);
    const badge = screen.getByText(label);
    expect(badge).toHaveAttribute('data-status', status);
    expect(badge.className).toMatch(new RegExp(`${color}-`));
  });
});

describe('StockBar', () => {
  it('shows "N / M available" and exposes the value to assistive tech', () => {
    render(<StockBar available={4} total={10} equipmentId="eq-1" />);
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText(/\/ 10 available/)).toBeInTheDocument();
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '4');
    expect(bar).toHaveAttribute('aria-valuemax', '10');
  });

  it.each([
    [8, 10, 'high'],
    [4, 10, 'medium'],
    [2, 10, 'low'],
    [0, 10, 'out'],
  ])('colours %i / %i as %s', (available, total, tone) => {
    const { container } = render(<StockBar available={available} total={total} />);
    expect(container.firstChild).toHaveAttribute('data-tone', tone);
  });

  it('says "Out of stock" at zero', () => {
    render(<StockBar available={0} total={3} />);
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
  });

  it('pulses only for live updates of its own equipment', () => {
    render(<StockBar available={5} total={10} equipmentId="eq-1" />);
    const value = screen.getByText('5');
    expect(value.className).not.toMatch(/animate-stock-pulse/);
    act(() => pulseBus.emit('other-id'));
    expect(screen.getByText('5').className).not.toMatch(/animate-stock-pulse/);
    act(() => pulseBus.emit('eq-1'));
    expect(screen.getByText('5').className).toMatch(/animate-stock-pulse/);
  });
});

describe('RoleRoute', () => {
  const renderAs = (role) =>
    render(
      <AuthContext.Provider value={{ user: role ? { id: '1', name: 'T', role } : null }}>
        <MemoryRouter
          initialEntries={['/staff']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <Routes>
            <Route element={<RoleRoute roles={['staff', 'admin']} />}>
              <Route path="/staff" element={<p>Staff area</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

  it('renders the child route for an allowed role', () => {
    renderAs('staff');
    expect(screen.getByText('Staff area')).toBeInTheDocument();
  });

  it('allows any listed role', () => {
    renderAs('admin');
    expect(screen.getByText('Staff area')).toBeInTheDocument();
  });

  it('shows the 403 page for a disallowed role', () => {
    renderAs('student');
    expect(screen.queryByText('Staff area')).not.toBeInTheDocument();
    expect(screen.getByText(/403/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /go back/i })).toBeInTheDocument();
  });

  it('shows the 403 page when there is no user', () => {
    renderAs(null);
    expect(screen.getByText(/don’t have access/)).toBeInTheDocument();
  });
});
