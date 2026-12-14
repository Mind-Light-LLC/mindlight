import api from '@api/client';

/**
 * Stripe Connect slice of the financials domain: account onboarding, live
 * account status, and the settlements read. Split out of financials.ts on
 * 2026-08-17 when the list-payouts addition pushed that file over the
 * modularity cap; financials.ts spreads this object so `financialsApi`
 * callers are unchanged (the financialTransactionMatch pattern).
 */
export const financialsStripeConnectApi = {
  createStripeConnectAccount: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'connect-account', ...params }),

  /** Force-sync the connected account's live status (charges_enabled) from Stripe. */
  getStripeConnectStatus: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'connect-account-status', ...params }),

  /** Recent Stripe -> bank settlements for the connected account (billing admins). */
  listStripePayouts: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'list-payouts', ...params }),
};
