import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import StaffBillingView from './StaffBillingView';

vi.mock('../components/WorkspaceBillingMetricsCards', () => ({
  default: () => <div data-testid="workspace-metrics-cards">Workspace Metrics</div>,
}));

describe('StaffBillingView', () => {
  it('renders read-only notice, plan pricing/status, metrics summary, and caps invoice preview to 5 rows', () => {
    const invoices = Array.from({ length: 7 }, (_, index) => ({
      id: `inv-${index + 1}`,
      number: `INV-2026-00${index + 1}`,
      date: `Nov ${index + 1}, 2026`,
      amount: '$150.00',
      status: 'paid',
      pdfUrl: `https://pay.stripe.com/invoice/inv-${index + 1}/pdf`,
    }));

    render(
      <StaffBillingView
        data={{ invoices }}
        org={{
          name: 'Narika',
          plan_type: 'pro',
          subscription_status: 'active',
          owner_name: 'Executive Director',
        }}
        summary={{
          org: {
            id: 'org-1',
            name: 'Narika',
            logo_url: null,
            plan_type: 'pro',
            contact_email: 'ed@narika.org',
          },
          usage: null,
          aiLimits: null,
          counts: { activeTeamMembers: 5, events: 2, campaigns: 1, programs: 3 },
        }}
      />,
    );

    expect(
      screen.getByText('You have read-only access to billing. Contact your admin to make changes.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Narika')).toBeInTheDocument();
    expect(screen.getByText('$150')).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('Executive Director')).toBeInTheDocument();
    expect(screen.getByTestId('workspace-metrics-cards')).toBeInTheDocument();

    const region = screen.getByRole('region', { name: 'Recent organization invoices' });
    const table = within(region).getByRole('table');
    expect(within(table).getByText('INV-2026-001')).toBeInTheDocument();
    expect(within(table).getByText('INV-2026-005')).toBeInTheDocument();
    expect(within(table).queryByText('INV-2026-006')).not.toBeInTheDocument();
    expect(
      screen.getByText(/and 2 more invoices; an admin sees every invoice from the billing portal/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Phil AI Assistant')).toBeInTheDocument();
  });

  it('renders empty invoice notice, loading summary placeholder, and legacy verified Pro Max tier', () => {
    render(
      <StaffBillingView
        data={{ invoices: [] }}
        org={{
          name: 'All Peoples Community Center',
          plan_type: 'verified',
          subscription_status: 'trialing',
          owner_name: null,
        }}
        loadingSummary
      />,
    );

    expect(screen.getByText('Pro Max')).toBeInTheDocument();
    expect(screen.getByText('$250')).toBeInTheDocument();
    expect(screen.getByText('TRIALING')).toBeInTheDocument();
    expect(screen.getByText('Loading workspace usage summary...')).toBeInTheDocument();
    expect(screen.getByText('No invoices found')).toBeInTheDocument();
    expect(screen.getByText('Verified Trust Badge')).toBeInTheDocument();
  });
});
