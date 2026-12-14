import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import AccountOverviewCard, { formatBillingPlanTier } from './AccountOverviewCard';
import type { AccountOverviewCardProps } from './AccountOverviewCard';

const openBillingPortal = vi.fn();
const redirectToCheckout = vi.fn();
let mockStripeOrgId: string | undefined;

vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: (nonprofitId?: string) => {
    mockStripeOrgId = nonprofitId;
    return {
      openBillingPortal,
      redirectToCheckout,
      isRedirecting: false,
    };
  },
}));

function renderOverview(overrides: Partial<AccountOverviewCardProps> = {}) {
  const defaultProps: AccountOverviewCardProps = {
    user: { id: 'user-1', email: 'ada@narika.org' },
    profile: { full_name: 'Ada Lovelace', user_type: 'nonprofit_admin', nonprofit_id: 'org-1' },
    userRole: 'admin',
    isPendingMember: false,
    orgData: {
      id: 'org-1',
      name: 'Narika',
      ein: '94-3178823',
      plan_type: 'plus',
      stripe_customer_id: 'cus_org_123',
    },
    pendingOrgSummary: null,
    ...overrides,
  };

  return render(
    <MemoryRouter>
      <AccountOverviewCard {...defaultProps} />
    </MemoryRouter>,
  );
}

describe('AccountOverviewCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStripeOrgId = undefined;
  });

  it('renders account holder details, Workspace Admin pill, EIN, plan tier, dashboard link, and Stripe portal button', async () => {
    const user = userEvent.setup();
    renderOverview();

    expect(screen.getByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText('ada@narika.org')).toBeInTheDocument();
    expect(screen.getByText('Workspace Admin')).toBeInTheDocument();
    expect(screen.getByText('Narika')).toBeInTheDocument();
    expect(screen.getByText('EIN 94-3178823')).toBeInTheDocument();
    expect(screen.getByText('Plus ($50/mo)')).toBeInTheDocument();

    const dashLink = screen.getByRole('link', { name: /open dashboard/i });
    expect(dashLink).toHaveAttribute('href', '/dashboard/org-1');

    const stripeBtn = screen.getByRole('button', { name: /manage billing in stripe/i });
    expect(mockStripeOrgId).toBe('org-1');
    await user.click(stripeBtn);
    expect(openBillingPortal).toHaveBeenCalledTimes(1);
  });

  it('falls back to email local part when full_name is absent and hides Stripe portal for non-admins', () => {
    renderOverview({
      profile: { full_name: '   ', user_type: 'nonprofit_admin', nonprofit_id: 'org-1' },
      userRole: 'staff',
    });

    expect(screen.getByRole('heading', { name: 'ada' })).toBeInTheDocument();
    expect(screen.getByText('Team Member')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /manage billing in stripe/i }),
    ).not.toBeInTheDocument();
  });

  it('shows Verification Pending and pending organization name for pending workspace members', () => {
    renderOverview({
      userRole: 'pending_member',
      isPendingMember: true,
      orgData: null,
      profile: {
        full_name: 'Grace Hopper',
        workspaceAccess: {
          accessState: 'pending_member',
          pendingNonprofitId: 'org-pending',
        },
      },
      pendingOrgSummary: {
        org: {
          id: 'org-pending',
          name: 'Bay Area Shelter Network',
          logo_url: null,
          plan_type: 'pro',
          contact_email: 'ops@basn.org',
        },
        roster: [],
        usage: null,
        personalUsage: { philAssistantRuns30d: 0 },
        primaryContact: null,
      },
    });

    expect(screen.getByText('Verification Pending')).toBeInTheDocument();
    expect(screen.getByText('Bay Area Shelter Network')).toBeInTheDocument();
    expect(screen.getByText('Pro ($250/mo)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open dashboard/i })).toBeInTheDocument();
  });

  it('shows Supporter pill and Connect your nonprofit action when a donor has no organization workspace', () => {
    renderOverview({
      userRole: 'donor',
      orgData: null,
      profile: { full_name: 'Sam Supporter', user_type: 'donor', nonprofit_id: null },
    });

    expect(screen.getByText('Supporter')).toBeInTheDocument();
    expect(screen.getByText('No organization workspace connected')).toBeInTheDocument();
    expect(screen.getByText('Standard ($0/mo)')).toBeInTheDocument();
    const connectLink = screen.getByRole('link', { name: /connect your nonprofit/i });
    expect(connectLink).toHaveAttribute('href', '/onboarding');
  });

  it('shows Account Active pill when signed in without an organization or donor role', () => {
    renderOverview({
      userRole: 'unaffiliated',
      orgData: null,
      profile: { full_name: 'New Operator', user_type: 'nonprofit_admin', nonprofit_id: null },
    });

    expect(screen.getByText('Account Active')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /connect your nonprofit/i })).toHaveAttribute(
      'href',
      '/onboarding',
    );
  });

  it('formats all supported plan tiers accurately', () => {
    expect(formatBillingPlanTier(null)).toBe('Standard ($0/mo)');
    expect(formatBillingPlanTier('free')).toBe('Standard ($0/mo)');
    expect(formatBillingPlanTier('plus')).toBe('Plus ($50/mo)');
    expect(formatBillingPlanTier('pro')).toBe('Pro ($250/mo)');
    expect(formatBillingPlanTier('pro_max')).toBe('Pro Max ($250/mo)');
    expect(formatBillingPlanTier('verified_partner')).toBe('Pro Max ($250/mo)');
  });
});
