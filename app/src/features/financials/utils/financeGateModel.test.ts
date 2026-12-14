import { describe, expect, it } from 'vitest';
import { deriveFinanceGateState } from './financeGateModel';

const LIVE_INPUT = {
  verificationStatus: 'fully_verified',
  chargesEnabled: true,
  stripeAccountId: 'acct_123',
};

describe('deriveFinanceGateState', () => {
  it('reports donations live for a fully verified org with charges enabled', () => {
    expect(deriveFinanceGateState(LIVE_INPUT)).toEqual({
      donationsLive: true,
      reason: null,
      nextStepLabel: null,
      known: true,
    });
  });

  it.each(['in_review', 'pending_review'])('maps %s to verification_in_progress', (status) => {
    const state = deriveFinanceGateState({ ...LIVE_INPUT, verificationStatus: status });
    expect(state.donationsLive).toBe(false);
    expect(state.reason).toBe('verification_in_progress');
    expect(state.nextStepLabel).toBe('View verification status');
    expect(state.known).toBe(true);
  });

  it.each(['unverified', 'email_verified', 'phone_verified', 'document_verified', null])(
    'maps %s to not_verified',
    (status) => {
      const state = deriveFinanceGateState({ ...LIVE_INPUT, verificationStatus: status });
      expect(state.donationsLive).toBe(false);
      expect(state.reason).toBe('not_verified');
      expect(state.nextStepLabel).toBe('Start verification');
      expect(state.known).toBe(true);
    },
  );

  it('reports no_connect_account when verified with a null Stripe account', () => {
    const state = deriveFinanceGateState({ ...LIVE_INPUT, stripeAccountId: null });
    expect(state.reason).toBe('no_connect_account');
    expect(state.nextStepLabel).toBe('Connect a payout account');
    expect(state.donationsLive).toBe(false);
  });

  it('reports charges_disabled when verified and connected but charges are off', () => {
    for (const chargesEnabled of [false, null]) {
      const state = deriveFinanceGateState({ ...LIVE_INPUT, chargesEnabled });
      expect(state.reason).toBe('charges_disabled');
      expect(state.nextStepLabel).toBe('Finish payout account setup');
      expect(state.donationsLive).toBe(false);
    }
  });

  it('returns known: false instead of guessing when a needed input is missing', () => {
    const unknown = { donationsLive: false, reason: null, nextStepLabel: null, known: false };
    expect(deriveFinanceGateState({})).toEqual(unknown);
    expect(deriveFinanceGateState({ chargesEnabled: true, stripeAccountId: 'acct' })).toEqual(
      unknown,
    );
    expect(deriveFinanceGateState({ verificationStatus: 'fully_verified' })).toEqual(unknown);
    expect(
      deriveFinanceGateState({ verificationStatus: 'fully_verified', stripeAccountId: 'acct' }),
    ).toEqual(unknown);
  });
});
