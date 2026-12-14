import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock('@api/client', () => ({
  default: { invoke: invokeMock },
}));

import { financialsCheckoutApi } from './financialsCheckout';

describe('financialsCheckoutApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invokeMock.mockResolvedValue({ data: { confirmed: true }, error: null });
  });

  it('invokes stripe-api confirm-subscription-checkout', async () => {
    await financialsCheckoutApi.confirmSubscriptionCheckout({
      nonprofitId: 'org-1',
      sessionId: 'cs_live_sub123456',
    });

    expect(invokeMock).toHaveBeenCalledWith('stripe-api', {
      action: 'confirm-subscription-checkout',
      nonprofitId: 'org-1',
      sessionId: 'cs_live_sub123456',
    });
  });

  it('invokes stripe-api topup-checkout with packUsd', async () => {
    await financialsCheckoutApi.createTopupCheckout({
      nonprofitId: 'org-1',
      packUsd: 50,
      returnUrl: 'https://mindlight.studio',
    });

    expect(invokeMock).toHaveBeenCalledWith('stripe-api', {
      action: 'topup-checkout',
      nonprofitId: 'org-1',
      packUsd: 50,
      returnUrl: 'https://mindlight.studio',
    });
  });

  it('invokes stripe-api confirm-topup-checkout', async () => {
    await financialsCheckoutApi.confirmTopupCheckout({
      nonprofitId: 'org-1',
      sessionId: 'cs_live_topup123456',
    });

    expect(invokeMock).toHaveBeenCalledWith('stripe-api', {
      action: 'confirm-topup-checkout',
      nonprofitId: 'org-1',
      sessionId: 'cs_live_topup123456',
    });
  });
});
