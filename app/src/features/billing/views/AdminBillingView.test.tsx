import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialogProvider } from '@components/ui/ConfirmDialog';
import AdminBillingView from './AdminBillingView';

vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: () => ({
    redirectToCheckout: vi.fn(),
    openBillingPortal: vi.fn(),
    isRedirecting: false,
  }),
}));

vi.mock('@lib/stripeClient', () => ({
  getStripePromise: () => null,
}));

const SAMPLE_BILLING_DATA = {
  invoices: [],
  paymentMethods: [
    {
      id: 'pm_1',
      brand: 'Visa',
      last4: '4242',
      expMonth: 9,
      expYear: 2028,
    },
  ],
};

describe('AdminBillingView role gating', () => {
  it('shows card brand and last4 to organization admins', () => {
    render(
      <ConfirmDialogProvider>
        <AdminBillingView
          data={SAMPLE_BILLING_DATA}
          org={{ id: 'org-1', name: 'Monterey Youth Alliance', plan_type: 'plus' }}
          user={{ id: 'u-1' }}
          onRefresh={vi.fn()}
          userRole="admin"
          summary={null}
        />
      </ConfirmDialogProvider>,
    );

    expect(screen.getByText('Monterey Youth Alliance')).toBeInTheDocument();
    expect(screen.getByText(/4242/)).toBeInTheDocument();
    expect(screen.getByTitle('Remove this card')).toBeInTheDocument();
  });

  it('masks saved card details from non-admin staff', () => {
    render(
      <ConfirmDialogProvider>
        <AdminBillingView
          data={SAMPLE_BILLING_DATA}
          org={{ id: 'org-1', name: 'Monterey Youth Alliance', plan_type: 'plus' }}
          user={{ id: 'u-2' }}
          onRefresh={vi.fn()}
          userRole="staff"
          summary={null}
        />
      </ConfirmDialogProvider>,
    );

    expect(screen.queryByText(/4242/)).toBeNull();
    expect(screen.getByText('Only admins can view details')).toBeInTheDocument();
    expect(screen.queryByTitle('Remove this card')).toBeNull();
  });
});
