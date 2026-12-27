import { render, screen } from '@testing-library/react';
import type { Resource } from '@/lib/types';
import { ResourceCard } from '../resource-card';

const base: Resource = {
  id: '6b303ed002a532a24937ed34',
  name: 'Digital Oscilloscope',
  description: '100 MHz, 4 channels.',
  category: 'Measurement',
  location: 'Electronics Lab',
  imageUrl: null,
  totalQuantity: 8,
  availableQuantity: 3,
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const renderCard = (overrides: Partial<Resource> = {}) =>
  render(
    <ul>
      <ResourceCard resource={{ ...base, ...overrides }} />
    </ul>,
  );

describe('ResourceCard', () => {
  it('shows the free units as a number and a word, and links to the detail page', () => {
    renderCard();
    expect(screen.getByText('3 of 8 available')).toBeInTheDocument();
    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Digital Oscilloscope' })).toHaveAttribute(
      'href',
      '/resources/6b303ed002a532a24937ed34',
    );
  });

  it('says when none are left', () => {
    renderCard({ name: 'Thermal Camera', totalQuantity: 1, availableQuantity: 0 });
    expect(screen.getByText('0 of 1 available')).toBeInTheDocument();
    expect(screen.getByText('All lent out')).toBeInTheDocument();
    expect(screen.queryByText('Available')).not.toBeInTheDocument();
  });

  it('warns when only one unit is left', () => {
    renderCard({ totalQuantity: 5, availableQuantity: 1 });
    expect(screen.getByText('1 of 5 available')).toBeInTheDocument();
    expect(screen.getByText('Few left')).toBeInTheDocument();
  });
});
