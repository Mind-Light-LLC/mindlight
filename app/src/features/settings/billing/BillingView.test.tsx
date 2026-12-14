import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockOpenBillingPortal = vi.hoisted(() => vi.fn());
const mockRedirectToCheckout = vi.hoisted(() => vi.fn());
const mockCreateTopupCheckout = vi.hoisted(() => vi.fn());
let mockWorkspaceState: Record<string, unknown> = {};

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => mockWorkspaceState,
}));

vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: () => ({
    redirectToCheckout: mockRedirectToCheckout,
    openBillingPortal: mockOpenBillingPortal,
    isRedirecting: false,
  }),
}));

vi.mock('@hooks/useStripePricing', () => ({
  ENTERPRISE_CALENDLY_URL: 'https://calendly.com/dishant-mindlight/30min',
  useStripePricing: () => ({
    isLoading: false,
    tiers: [
      { id: 'free', name: 'Standard', price: '0', priceAnnual: '0', features: [] },
      { id: 'plus', name: 'Mind Light Plus', price: '50', priceAnnual: '500', features: [] },
      { id: 'pro', name: 'Mind Light Pro', price: '250', priceAnnual: '2500', features: [] },
      {
        id: 'enterprise',
        name: 'Enterprise',
        price: 'Reach out for pricing',
        priceAnnual: 'Reach out for pricing',
        features: [],
      },
    ],
  }),
}));

vi.mock('@api/domains/financialsCheckout', () => ({
  financialsCheckoutApi: {
    createTopupCheckout: mockCreateTopupCheckout,
  },
}));

vi.mock('./useBillingFinancials', () => ({
  useBillingFinancials: () => ({
    invoices: [],
    paymentMethods: [],
    loading: false,
  }),
}));

vi.mock('./PaymentMethodCard', () => ({
  PaymentMethodCard: () => <div data-testid="payment-method-card" />,
}));

vi.mock('./InvoicesCard', () => ({
  InvoicesCard: () => <div data-testid="invoices-card" />,
}));

import BillingView from './BillingView';

describe('BillingView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWorkspaceState = {
      nonprofitId: 'org-1',
      planTier: 'plus',
      isAdminOrFounder: true,
    };
  });

  it('renders clean Plus channel summary without any false verified-org gate and renders rollover top-up packs', () => {
    render(
      <BillingView
        nonprofit={{
          id: 'org-1',
          name: 'Bay Area Community Kitchen',
          plan_type: 'plus',
          subscription_status: 'active',
          stripe_customer_id: 'cus_123',
        }}
        team={[{ id: 'm1' }, { id: 'm2' }]}
      />,
    );

    expect(screen.getByText('iMessage and live voice on Plus and up')).toBeInTheDocument();
    expect(screen.queryByText(/with a verified organization/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add \$20 pack/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /add \$50 pack/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /add \$100 pack/i })).toBeEnabled();
  });

  it('shows accessible past_due payment alert while keeping paid plan active during retry grace', () => {
    render(
      <BillingView
        nonprofit={{
          id: 'org-1',
          name: 'Bay Area Community Kitchen',
          plan_type: 'plus',
          subscription_status: 'past_due',
          stripe_customer_id: 'cus_123',
        }}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/recent subscription payment failed/i);
    expect(alert).toHaveTextContent(/remains active during this grace window/i);
    expect(screen.getByText('Payment retry in progress')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /update payment method/i }));
    expect(mockOpenBillingPortal).toHaveBeenCalledTimes(1);
  });

  it('downgrades displayed plan to Standard when subscription_status is unpaid', () => {
    mockWorkspaceState = {
      nonprofitId: 'org-1',
      planTier: 'free',
      isAdminOrFounder: true,
    };

    render(
      <BillingView
        nonprofit={{
          id: 'org-1',
          name: 'Bay Area Community Kitchen',
          plan_type: 'pro',
          subscription_status: 'unpaid',
          stripe_customer_id: 'cus_123',
        }}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/subscription paused after failed payment retries/i);
    expect(alert).toHaveTextContent(/running on Standard \(\$0\)/i);
  });

  it('starts a Stripe Checkout session when an admin clicks a rollover usage pack', async () => {
    const assignSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, origin: 'https://mindlight.studio', assign: assignSpy },
    });
    mockCreateTopupCheckout.mockResolvedValue({
      data: { url: 'https://checkout.stripe.com/c/pay/cs_live_topup50' },
      error: null,
    });

    render(
      <BillingView
        nonprofit={{
          id: 'org-1',
          name: 'Bay Area Community Kitchen',
          plan_type: 'plus',
          subscription_status: 'active',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /add \$50 pack/i }));

    await waitFor(() =>
      expect(mockCreateTopupCheckout).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        packUsd: 50,
        returnUrl: 'https://mindlight.studio',
      }),
    );
    expect(assignSpy).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_live_topup50');
  });

  it('disables top-up pack purchases and plan changes for non-admin team members', () => {
    mockWorkspaceState = {
      nonprofitId: 'org-1',
      planTier: 'plus',
      isAdminOrFounder: false,
      isPlatformAdmin: false,
    };

    render(
      <BillingView
        nonprofit={{
          id: 'org-1',
          name: 'Bay Area Community Kitchen',
          plan_type: 'plus',
          subscription_status: 'past_due',
        }}
      />,
    );

    expect(screen.getByRole('button', { name: /add \$20 pack/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /change plan/i })).toBeDisabled();
    expect(screen.getByText(/ask a workspace admin to update billing/i)).toBeInTheDocument();
  });
});
