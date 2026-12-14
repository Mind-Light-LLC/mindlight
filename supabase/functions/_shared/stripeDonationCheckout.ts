/**
 * Shared Stripe Checkout Session creation for nonprofit donations (Connect destination).
 * Used by stripe-api (authenticated) and donate-public (anonymous, gated).
 */
import Stripe from 'https://esm.sh/stripe@14.14.0?target=deno';

/**
 * Donor-facing payment rails on the hosted donation Checkout.
 * - card: always on (wallets ride on card at Stripe-hosted Checkout: Apple Pay
 *   and Google Pay surface automatically on supported devices).
 * - cashapp: Cash App Pay (US mobile).
 * - us_bank_account: ACH debit; settles async, see the webhook's
 *   checkout.session.async_payment_* handling.
 * - link: Stripe Link one-click.
 * The map projection's giving_methods list (public_map_items sync) mirrors
 * these rails; keep the two in sync when adding a method.
 */
export const DONATION_PAYMENT_METHOD_TYPES = [
  'card',
  'cashapp',
  'us_bank_account',
  'link',
] as const;

/** Rails that support subscriptions (Cash App Pay cannot bill recurring). */
export const RECURRING_PAYMENT_METHOD_TYPES = ['card', 'us_bank_account', 'link'] as const;

export type DonationInterval = 'once' | 'monthly' | 'quarterly' | 'yearly';

export const DONATION_INTERVALS: readonly DonationInterval[] = [
  'once',
  'monthly',
  'quarterly',
  'yearly',
];

export function isDonationInterval(value: unknown): value is DonationInterval {
  return typeof value === 'string' && (DONATION_INTERVALS as readonly string[]).includes(value);
}

/**
 * Stripe price recurrence for a donation interval; null means a one-time gift.
 * Quarterly is month x3 (Stripe has no native quarter interval).
 */
export function recurringPriceConfig(
  interval: DonationInterval,
): { interval: 'month' | 'year'; interval_count: number } | null {
  switch (interval) {
    case 'monthly':
      return { interval: 'month', interval_count: 1 };
    case 'quarterly':
      return { interval: 'month', interval_count: 3 };
    case 'yearly':
      return { interval: 'year', interval_count: 1 };
    default:
      return null;
  }
}

export type DonationCheckoutSessionParams = {
  stripe: InstanceType<typeof Stripe>;
  nonprofitId: string;
  nonprofitName: string;
  stripeAccountId: string;
  /** Amount in dollars (USD). */
  amount: number;
  campaignId?: string | null;
  donorEmail?: string | null;
  donorName?: string | null;
  donorProfileId?: string | null;
  /**
   * Legacy: origin only, e.g. https://mindlight.studio — builds /donate/success.
   * Prefer hostedGivingBaseUrl for campaign flows.
   */
  returnUrl?: string | null;
  /**
   * Full base URL of the hosted giving page (no trailing slash), e.g.
   * https://mindlight.studio/donate/npId/campaignId
   */
  hostedGivingBaseUrl?: string | null;
  /** Extra string metadata (Stripe limits ~50 keys, values must be strings). */
  extraMetadata?: Record<string, string>;
  /** Stripe idempotency key so a retried create does not open a duplicate session. */
  idempotencyKey?: string;
  /** Gift cadence; anything other than 'once' opens a subscription checkout. */
  interval?: DonationInterval;
};

export async function createDonationCheckoutSession(
  params: DonationCheckoutSessionParams,
): Promise<{ sessionId: string; url: string | null }> {
  const {
    stripe,
    nonprofitId,
    nonprofitName,
    stripeAccountId,
    amount,
    campaignId,
    donorEmail,
    donorName,
    donorProfileId,
    returnUrl,
    hostedGivingBaseUrl,
    extraMetadata = {},
    idempotencyKey,
    interval = 'once',
  } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('amount must be a positive number');
  }

  const baseMindLight = 'https://mindlight.studio';

  let success_url: string;
  let cancel_url: string;

  if (hostedGivingBaseUrl && hostedGivingBaseUrl.startsWith('http')) {
    const trimmed = hostedGivingBaseUrl.replace(/\/$/, '');
    success_url = `${trimmed}/thank-you?session_id={CHECKOUT_SESSION_ID}`;
    cancel_url = `${trimmed}?cancelled=1`;
  } else {
    const origin = (returnUrl || baseMindLight).replace(/\/$/, '');
    success_url = `${origin}/donate/success?session_id={CHECKOUT_SESSION_ID}`;
    cancel_url = `${origin}/donate/cancel`;
  }

  const metadata: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(extraMetadata).map(([k, v]) => [k, typeof v === 'string' ? v : String(v)]),
    ),
    nonprofit_id: nonprofitId,
    campaign_id: campaignId || '',
    donor_name: donorName || '',
    donor_email: donorEmail || '',
    donor_profile_id: donorProfileId || '',
    payment_kind: 'donation',
    donation_interval: interval,
  };

  const recurring = recurringPriceConfig(interval);

  const session = recurring
    ? // Recurring gift: subscription mode. transfer_data on the subscription
      // routes every cycle to the nonprofit's connected account with no
      // application fee (the platform's zero-fee posture). Each cycle is
      // recorded by the webhook's invoice.paid handler; metadata rides on the
      // subscription so invoices can identify the nonprofit.
      await stripe.checkout.sessions.create(
        {
          mode: 'subscription',
          payment_method_types: [...RECURRING_PAYMENT_METHOD_TYPES],
          line_items: [
            {
              price_data: {
                currency: 'usd',
                unit_amount: Math.round(amount * 100),
                recurring,
                product_data: { name: `${intervalNoun(interval)} donation to ${nonprofitName}` },
              },
              quantity: 1,
            },
          ],
          customer_email: donorEmail || undefined,
          success_url,
          cancel_url,
          metadata,
          subscription_data: {
            transfer_data: { destination: stripeAccountId },
            metadata,
          },
        },
        idempotencyKey ? { idempotencyKey } : undefined,
      )
    : await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          payment_method_types: [...DONATION_PAYMENT_METHOD_TYPES],
          line_items: [
            {
              price_data: {
                currency: 'usd',
                unit_amount: Math.round(amount * 100),
                product_data: { name: `Donation to ${nonprofitName}` },
              },
              quantity: 1,
            },
          ],
          customer_email: donorEmail || undefined,
          success_url,
          cancel_url,
          metadata,
          // metadata rides on the PaymentIntent too so async settlements (ACH)
          // can be recorded from payment_intent.succeeded even if session
          // events are missed; the donations unique index dedups.
          payment_intent_data: {
            transfer_data: { destination: stripeAccountId },
            metadata,
          },
        },
        idempotencyKey ? { idempotencyKey } : undefined,
      );

  return { sessionId: session.id, url: session.url };
}

function intervalNoun(interval: DonationInterval): string {
  switch (interval) {
    case 'monthly':
      return 'Monthly';
    case 'quarterly':
      return 'Quarterly';
    case 'yearly':
      return 'Yearly';
    default:
      return 'One-time';
  }
}
