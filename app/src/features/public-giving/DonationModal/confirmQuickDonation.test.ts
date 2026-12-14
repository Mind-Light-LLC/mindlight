import { describe, expect, it, vi } from 'vitest';
import type { Stripe } from '@stripe/stripe-js';
import { finishQuickDonationAuth } from './confirmQuickDonation';

vi.mock('@lib/stripeClient', () => ({ getStripePromise: () => null }));

const stripeWith = (result: unknown) =>
  ({ handleNextAction: vi.fn().mockResolvedValue(result) }) as unknown as Stripe;

describe('finishQuickDonationAuth', () => {
  it('runs 3D Secure on the same intent and reports success', async () => {
    const stripe = stripeWith({ paymentIntent: { status: 'succeeded' } });
    const outcome = await finishQuickDonationAuth('pi_secret_1', () => Promise.resolve(stripe));
    expect(outcome).toEqual({ kind: 'succeeded' });
    expect(stripe.handleNextAction).toHaveBeenCalledWith({ clientSecret: 'pi_secret_1' });
  });

  it('reports the bank decline message', async () => {
    const stripe = stripeWith({ error: { message: 'Authentication failed.' } });
    const outcome = await finishQuickDonationAuth('pi_secret_1', () => Promise.resolve(stripe));
    expect(outcome).toEqual({ kind: 'failed', message: 'Authentication failed.' });
  });

  it('fails cleanly without a client secret or without Stripe.js', async () => {
    expect((await finishQuickDonationAuth(null)).kind).toBe('failed');
    expect((await finishQuickDonationAuth('pi_secret_1', () => null)).kind).toBe('failed');
  });

  it('a still-unconfirmed intent is not a success', async () => {
    const stripe = stripeWith({ paymentIntent: { status: 'requires_payment_method' } });
    const outcome = await finishQuickDonationAuth('pi_secret_1', () => Promise.resolve(stripe));
    expect(outcome.kind).toBe('failed');
  });
});
