import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CommitmentsView } from './CommitmentsView';

vi.mock('./usePledges', () => ({
  usePledges: () => ({
    pledges: [],
    loading: false,
    saving: false,
    error: null,
    createPledge: vi.fn(),
    recordPayment: vi.fn(),
    cancelPledge: vi.fn(),
  }),
}));

describe('CommitmentsView (Board 30)', () => {
  it('switches across Pledges, Recurring and Gifts segments', () => {
    render(
      <CommitmentsView
        donations={[
          {
            id: 'g1',
            is_recurring: false,
            amount: 500,
            donor_name: 'Ada Lovelace',
            received_date: '2026-07-01',
          },
        ]}
      />,
    );

    expect(screen.getByRole('tab', { name: 'Pledges' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Recurring' }));
    expect(screen.getByText(/No gifts are marked as recurring yet/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Gifts' }));
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText(/1 one-time gift/i)).toBeInTheDocument();
  });
});
