import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import NoWorkspaceBillingCard from './NoWorkspaceBillingCard';

describe('NoWorkspaceBillingCard', () => {
  it('renders honest Standard $0 forever copy and onboarding + dashboard links when no workspace is connected', () => {
    render(
      <MemoryRouter>
        <NoWorkspaceBillingCard invoices={[]} />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(
        'No active workspace subscription yet. Mind Light Standard is $0 forever once you connect your organization.',
      ),
    ).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /find your organization/i })).toHaveAttribute(
      'href',
      '/onboarding',
    );
    expect(screen.getByRole('link', { name: /open dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(
      screen.queryByRole('region', { name: /personal billing invoices/i }),
    ).not.toBeInTheDocument();
  });

  it('renders personal invoices in a semantic accessible table inside a focusable region when present', () => {
    render(
      <MemoryRouter>
        <NoWorkspaceBillingCard
          dashboardHref="/dashboard"
          invoices={[
            {
              id: 'inv_1',
              number: 'INV-2026-001',
              date: 'Nov 1, 2026',
              amount: '$40.00',
              status: 'paid',
              pdfUrl: 'https://pay.stripe.com/invoice/inv_1/pdf',
            },
          ]}
        />
      </MemoryRouter>,
    );

    const region = screen.getByRole('region', { name: 'Personal billing invoices' });
    expect(region).toHaveAttribute('tabIndex', '0');

    const table = within(region).getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Invoice' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Date' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Amount' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Receipt' })).toBeInTheDocument();

    expect(within(table).getByText('INV-2026-001')).toBeInTheDocument();
    expect(within(table).getByText('$40.00')).toBeInTheDocument();
    expect(within(table).getByText('PAID')).toBeInTheDocument();

    const pdfLink = within(table).getByRole('link', { name: /download pdf for inv-2026-001/i });
    expect(pdfLink).toHaveAttribute('href', 'https://pay.stripe.com/invoice/inv_1/pdf');
  });
});
