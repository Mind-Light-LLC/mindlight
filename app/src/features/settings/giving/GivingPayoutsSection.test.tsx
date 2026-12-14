import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GivingPayoutsSection } from './GivingPayoutsSection';
import { readGivingOrgInfo } from './givingModel';

const getStripeConnectStatus = vi.fn();

vi.mock('@api', () => ({
  financialsApi: {
    getStripeConnectStatus: (...a: unknown[]) => getStripeConnectStatus(...a),
    createStripeConnectAccount: vi.fn(),
  },
  updateNonprofit: vi.fn(),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

const ORG = {
  id: 'np-1',
  name: 'River Valley Food Bank',
  stripe_account_id: 'acct_1234567890',
  charges_enabled: false,
  allow_donations: false,
  verification_status: 'document_verified',
};

function renderFor(org: Record<string, unknown>, canManage = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <GivingPayoutsSection info={readGivingOrgInfo(org)} canManage={canManage} />
    </QueryClientProvider>,
  );
}

describe('GivingPayoutsSection', () => {
  beforeEach(() => getStripeConnectStatus.mockReset());

  it('reads live Stripe status on load and shows the switch once onboarding is done', async () => {
    getStripeConnectStatus.mockResolvedValue({
      data: { connected: true, chargesEnabled: true },
      error: null,
    });
    renderFor(ORG);
    expect(await screen.findByText('Payouts connected')).toBeInTheDocument();
    expect(getStripeConnectStatus).toHaveBeenCalledWith({ nonprofitId: 'np-1' });
    expect(screen.getByText('Accept donations')).toBeInTheDocument();
    expect(screen.queryByText('Payouts not set up')).not.toBeInTheDocument();
  });

  it('shows exactly what Stripe still needs and a continue button', async () => {
    getStripeConnectStatus.mockResolvedValue({
      data: {
        connected: true,
        chargesEnabled: false,
        requirements: { currentlyDue: ['external_account'], pastDue: [] },
      },
      error: null,
    });
    renderFor(ORG);
    expect(await screen.findByText('A bank account for payouts')).toBeInTheDocument();
    expect(screen.getByText('Stripe needs more information')).toBeInTheDocument();
    expect(screen.getByText('Continue Stripe setup')).toBeInTheDocument();
    expect(screen.queryByText('Accept donations')).not.toBeInTheDocument();
  });

  it('never says donations are on for an unverified org, even with the switch on', async () => {
    getStripeConnectStatus.mockResolvedValue({
      data: { connected: true, chargesEnabled: true },
      error: null,
    });
    const { container } = renderFor({
      ...ORG,
      allow_donations: true,
      verification_status: 'email_verified',
    });
    expect(await screen.findByText('Finish verification')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Donations are on/);
    expect(screen.queryByText('Accept donations')).not.toBeInTheDocument();
  });

  it('does not call Stripe when there is no account yet', () => {
    renderFor({ ...ORG, stripe_account_id: null });
    expect(screen.getByText('Payouts not set up')).toBeInTheDocument();
    expect(screen.getByText('Connect Stripe')).toBeInTheDocument();
    expect(getStripeConnectStatus).not.toHaveBeenCalled();
  });

  it('falls back to the saved status when Stripe cannot be reached', async () => {
    getStripeConnectStatus.mockResolvedValue({ data: null, error: new Error('boom') });
    renderFor({ ...ORG, charges_enabled: true });
    expect(await screen.findByRole('status')).toHaveTextContent(/last saved status/);
    expect(screen.getByText('Payouts connected')).toBeInTheDocument();
  });
});
