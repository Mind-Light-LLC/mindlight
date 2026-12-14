/**
 * Finishes a one-click gift that Stripe sent back for 3D Secure.
 *
 * `quick-donation` charges a saved card on-session; when the bank wants the
 * donor to authenticate, the action returns `requiresAction` with the intent's
 * client secret, and Stripe.js runs the bank's challenge here in the page. The
 * modal used to answer that by opening a second, Checkout-based payment for the
 * same gift, which could only ever fail before (the edge refused every
 * one-click call) and would have left an abandoned intent after.
 */
import type { Stripe } from '@stripe/stripe-js';
import { getStripePromise } from '@lib/stripeClient';

export type QuickDonationOutcome = { kind: 'succeeded' } | { kind: 'failed'; message: string };

type StripeLoader = () => Promise<Stripe | null> | null;

export async function finishQuickDonationAuth(
  clientSecret: string | null | undefined,
  loadStripe: StripeLoader = getStripePromise as StripeLoader,
): Promise<QuickDonationOutcome> {
  if (!clientSecret) {
    return { kind: 'failed', message: 'Your bank asked for verification we could not start.' };
  }
  const stripe = await loadStripe();
  if (!stripe) {
    return { kind: 'failed', message: 'Card verification is unavailable right now.' };
  }
  const { error, paymentIntent } = await stripe.handleNextAction({ clientSecret });
  if (error) {
    return { kind: 'failed', message: error.message || 'Your bank did not approve this payment.' };
  }
  if (paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') {
    return { kind: 'succeeded' };
  }
  return { kind: 'failed', message: 'Your bank did not approve this payment.' };
}
