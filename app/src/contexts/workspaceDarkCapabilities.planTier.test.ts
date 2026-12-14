import { describe, expect, it } from 'vitest';
import { resolveWorkspacePlanTier } from './workspaceDarkCapabilities';

describe('resolveWorkspacePlanTier subscription status enforcement', () => {
  it('keeps active and trialing paid plans active', () => {
    const active = resolveWorkspacePlanTier({
      isDemoMode: false,
      planType: 'plus',
      subscriptionStatus: 'active',
      isProd: true,
    });
    expect(active.planTier).toBe('plus');
    expect(active.isSubscriptionPastDue).toBe(false);
    expect(active.isSubscriptionUnpaid).toBe(false);
  });

  it('preserves paid tier during past_due smart-retry grace while flagging isSubscriptionPastDue', () => {
    const pastDue = resolveWorkspacePlanTier({
      isDemoMode: false,
      planType: 'pro',
      subscriptionStatus: 'past_due',
      isProd: true,
    });
    expect(pastDue.planTier).toBe('pro');
    expect(pastDue.isSubscriptionPastDue).toBe(true);
    expect(pastDue.isSubscriptionUnpaid).toBe(false);
  });

  it('downgrades unpaid and canceled subscriptions to Standard (free) even if trialEndsAt is in the future', () => {
    const futureTrial = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const unpaid = resolveWorkspacePlanTier({
      isDemoMode: false,
      planType: 'pro',
      subscriptionStatus: 'unpaid',
      trialEndsAt: futureTrial,
      isProd: true,
    });
    expect(unpaid.planTier).toBe('free');
    expect(unpaid.isSubscriptionUnpaid).toBe(true);
    expect(unpaid.isSubscriptionPastDue).toBe(false);

    const canceled = resolveWorkspacePlanTier({
      isDemoMode: false,
      planType: 'plus',
      subscriptionStatus: 'canceled',
      trialEndsAt: futureTrial,
      isProd: true,
    });
    expect(canceled.planTier).toBe('free');
  });
});
