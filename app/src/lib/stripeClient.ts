import { loadStripe } from '@stripe/stripe-js';

export const STRIPE_PUBLISHABLE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;

let cachedPromise = null;

export function getStripePromise() {
  if (!STRIPE_PUBLISHABLE_KEY) return null;
  if (!cachedPromise) {
    cachedPromise = loadStripe(STRIPE_PUBLISHABLE_KEY);
  }
  return cachedPromise;
}
