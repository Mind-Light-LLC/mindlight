import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InvoicesCard from './InvoicesCard';

describe('InvoicesCard', () => {
  it('renders empty state when no invoices exist', () => {
    render(<InvoicesCard invoices={[]} />);
    expect(screen.getByText('No invoices yet')).toBeInTheDocument();
  });

  it('renders newest 4 invoices in an accessible table, states hidden count, and opens portal via View all', async () => {
    const onViewAll = vi.fn();
    const user = userEvent.setup();
    const invoices = Array.from({ length: 6 }, (_, index) => ({
      id: `inv-${index + 1}`,
      number: `INV-00${index + 1}`,
      date: `Oct ${index + 1}, 2026`,
      amount: '$40.00',
      status: 'paid',
    }));

    render(<InvoicesCard invoices={invoices} onViewAll={onViewAll} />);

    const region = screen.getByRole('region', { name: 'Recent workspace invoices' });
    const table = within(region).getByRole('table');
    expect(within(table).getByText('INV-001')).toBeInTheDocument();
    expect(within(table).getByText('INV-004')).toBeInTheDocument();
    expect(within(table).queryByText('INV-005')).not.toBeInTheDocument();

    expect(screen.getByText('and 2 more invoices')).toBeInTheDocument();

    const portalBtn = screen.getByRole('button', { name: /view all in billing portal/i });
    await user.click(portalBtn);
    expect(onViewAll).toHaveBeenCalledTimes(1);
  });
});
