import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import BillingContent, { type BillingContentProps } from './BillingContent';
import type { BillingRecordsData } from './billingPageTypes';

vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: () => ({
    openBillingPortal: vi.fn(),
    redirectToCheckout: vi.fn(),
    isRedirecting: false,
  }),
}));

vi.mock('../views/AdminBillingView', () => ({
  default: () => <div data-testid="admin-billing-view">Admin Billing View</div>,
}));

vi.mock('../views/StaffBillingView', () => ({
  default: () => <div data-testid="staff-billing-view">Staff Billing View</div>,
}));

vi.mock('../views/DonorBillingView', () => ({
  default: () => <div data-testid="donor-billing-view">Donor Billing View</div>,
}));

vi.mock('../PendingMemberWorkspaceBilling', () => ({
  default: () => <div data-testid="pending-billing-view">Pending Member Billing View</div>,
}));

const EMPTY_DATA: BillingRecordsData = {
  donations: [],
  tickets: [],
  rsvps: [],
  paymentMethods: [],
  invoices: [],
  usage: null,
};

function renderContent(overrides: Partial<BillingContentProps> = {}) {
  const props: BillingContentProps = {
    isPendingMember: false,
    pendingOrgSummary: null,
    pendingSummaryLoading: false,
    pendingSummaryError: null,
    userRole: 'unaffiliated',
    profile: { full_name: 'Operator One', user_type: 'nonprofit_admin', nonprofit_id: null },
    billingData: EMPTY_DATA,
    user: { id: 'u-1', email: 'operator@narika.org' },
    orgData: null,
    workspaceBillingSummary: null,
    workspaceSummaryLoading: false,
    workspaceSummaryError: null,
    handleRefresh: vi.fn(),
    ...overrides,
  };

  return render(
    <MemoryRouter>
      <BillingContent {...props} />
    </MemoryRouter>,
  );
}

describe('BillingContent', () => {
  it('renders AccountOverviewCard and AdminBillingView for an organization admin', async () => {
    renderContent({
      userRole: 'admin',
      orgData: { id: 'org-1', name: 'Narika', plan_type: 'pro' },
    });

    expect(screen.getByRole('region', { name: 'Account overview' })).toBeInTheDocument();
    expect(await screen.findByTestId('admin-billing-view')).toBeInTheDocument();
    expect(screen.queryByText(/no active workspace subscription yet/i)).not.toBeInTheDocument();
  });

  it('renders AccountOverviewCard and StaffBillingView for an organization staff member', async () => {
    renderContent({
      userRole: 'staff',
      orgData: { id: 'org-1', name: 'Narika', plan_type: 'plus' },
    });

    expect(screen.getByRole('region', { name: 'Account overview' })).toBeInTheDocument();
    expect(await screen.findByTestId('staff-billing-view')).toBeInTheDocument();
  });

  it('renders AccountOverviewCard and PendingMemberWorkspaceBilling for a pending member', async () => {
    renderContent({
      isPendingMember: true,
      userRole: 'pending_member',
      pendingOrgSummary: {
        org: {
          id: 'org-pending',
          name: 'Community Action Marin',
          logo_url: null,
          plan_type: 'free',
          contact_email: 'hello@camarin.org',
        },
        roster: [],
        usage: null,
        personalUsage: { philAssistantRuns30d: 0 },
        primaryContact: null,
      },
    });

    expect(screen.getByRole('region', { name: 'Account overview' })).toBeInTheDocument();
    expect(await screen.findByTestId('pending-billing-view')).toBeInTheDocument();
    expect(screen.queryByTestId('donor-billing-view')).not.toBeInTheDocument();
  });

  it('renders AccountOverviewCard and DonorBillingView for a donor', async () => {
    renderContent({
      userRole: 'donor',
      profile: { full_name: 'Maya Donor', user_type: 'donor', nonprofit_id: null },
    });

    expect(screen.getByRole('region', { name: 'Account overview' })).toBeInTheDocument();
    expect(await screen.findByTestId('donor-billing-view')).toBeInTheDocument();
  });

  it('renders NoWorkspaceBillingCard instead of a blank page when no org or donor role applies', () => {
    renderContent({
      userRole: 'unaffiliated',
      orgData: null,
      isPendingMember: false,
      billingData: {
        ...EMPTY_DATA,
        invoices: [
          {
            id: 'inv-personal-1',
            number: 'INV-009',
            date: 'Nov 12, 2026',
            amount: '$20.00',
            status: 'paid',
          },
        ],
      },
    });

    expect(screen.getByRole('region', { name: 'Account overview' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'No active workspace subscription yet. Mind Light Standard is $0 forever once you connect your organization.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('INV-009')).toBeInTheDocument();
  });
});
