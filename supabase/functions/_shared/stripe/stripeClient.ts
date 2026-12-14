// Shared Stripe SDK client for the payments Edge functions (stripe-api and
// stripe-webhook). Version pin must match stripe-api's own import.
import Stripe from 'https://esm.sh/stripe@14.14.0?target=deno';

export function getStripe() {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('STRIPE_SECRET_KEY not configured');
  return new Stripe(key, {
    apiVersion: '2026-02-25.clover',
    httpClient: Stripe.createFetchHttpClient(),
  });
}
