import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExpenseCard } from './ExpenseCard';
import type { RecurringExpenseRecord, RecurringMatchTransaction } from './helpers';

const expense: RecurringExpenseRecord = {
  id: 'rent-1',
  name: 'Office Rent',
  amount: 250000,
  frequency: 'monthly',
  due_day: 1,
  category: 'rent',
};

const vendors = [
  'Pacific Gas',
  'City Water',
  'Office Depot',
  'Janitorial Co',
  'Landlord LLC',
  'Waste Hauler',
];

const matchedPayments: RecurringMatchTransaction[] = vendors.map((vendor, index) => ({
  id: `pay-${index + 1}`,
  vendor_name: vendor,
  amount: -1200,
  transaction_date: `2026-0${index + 1}-15`,
  transaction_type: 'expense',
}));

describe('ExpenseCard recorded bank payments', () => {
  it('shows the payment preview count and reveals a hidden payment on the card', () => {
    render(
      <ExpenseCard
        expense={expense}
        matchedPayments={matchedPayments}
        onDelete={vi.fn()}
        onMatchPayment={vi.fn()}
        asOf={new Date(2026, 11, 1)}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Payments (6)' }));

    expect(screen.getByText('Showing 4 of 6 recorded bank payments')).toBeInTheDocument();
    expect(screen.getByText(/Janitorial Co/)).toBeInTheDocument();
    expect(screen.queryByText(/Waste Hauler/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show all recorded bank payments' }));

    expect(screen.getByText(/Waste Hauler/)).toBeInTheDocument();
    expect(screen.getByText(/Landlord LLC/)).toBeInTheDocument();
  });
});
