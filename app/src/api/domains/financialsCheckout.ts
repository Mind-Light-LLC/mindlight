import api from '@api/client';

export type TopupPackUsd = 20 | 50 | 100;

/**
 * Plan-checkout and usage-top-up slice of the financials domain. Kept out of
 * financials.ts, which is already past the modularity cap; callers import this
 * slice directly (the financialsStripeConnect pattern, without the spread).
 */
export const financialsCheckoutApi = {
  /**
   * Back from Stripe Checkout after a plan upgrade: the server asks Stripe
   * about `sessionId`, and when it paid for a plan for this org, writes the
   * plan and returns `{ confirmed: true, planTier }`. Billing admins only.
   */
  confirmSubscriptionCheckout: (params: { nonprofitId: string; sessionId: string }) =>
    api.invoke('stripe-api', { action: 'confirm-subscription-checkout', ...params }),

  /**
   * Starts a one-time Stripe Checkout session for a rollover Phil usage pack
   * ($20, $50, or $100). Billing admins only.
   */
  createTopupCheckout: (params: {
    nonprofitId: string;
    packUsd: TopupPackUsd;
    customerEmail?: string;
    returnUrl?: string;
  }) => api.invoke('stripe-api', { action: 'topup-checkout', ...params }),

  /**
   * Back from Stripe Checkout after a usage pack purchase: verifies payment
   * with Stripe and credits the rollover balance idempotently.
   */
  confirmTopupCheckout: (params: { nonprofitId: string; sessionId: string }) =>
    api.invoke('stripe-api', { action: 'confirm-topup-checkout', ...params }),
};
