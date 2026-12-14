// Plan upgrade and subscription lifecycle sync from Stripe Checkout and Webhooks.
//
// Shared across:
//   1. `stripe-webhook` (`checkout.session.completed`, `customer.subscription.updated`)
//   2. `stripe-api` (`confirm-subscription-checkout`)
//
// Both callers write identical values, and `customer.subscription.updated` resolves
// plan switches initiated in the Stripe Customer Portal from the active item's
// `price.lookup_key` or product `metadata.tier` (never relying solely on stale
// `subscription.metadata.plan_tier`). No `any`. No em dashes.

type WriterClient = {
  from(table: string): {
    update(values: Record<string, unknown>): {
      eq(column: string, value: unknown): PromiseLike<{ error: { message: string } | null }>;
    };
  };
};

/** Plan tiers recognized on settled sessions and existing subscriptions (pro_max grandfathered). */
export const SELLABLE_PLAN_TIERS: ReadonlySet<string> = new Set(['plus', 'pro', 'pro_max']);

/** Plan tiers offered for brand-new subscription checkouts (pro_max retired 2026-10-05). */
export const ACTIVE_CHECKOUT_PLAN_TIERS: ReadonlySet<string> = new Set(['plus', 'pro']);

export type NormalizedSubscriptionStatus =
  'active' | 'trialing' | 'past_due' | 'unpaid' | 'canceled' | 'inactive';

export interface PlanUpgrade {
  nonprofitId: string;
  planTier: string;
  customerId: string | null;
}

/** The fields of a Stripe Checkout session this module reads. */
export interface CheckoutSessionLike {
  id?: string | null;
  mode?: string | null;
  status?: string | null;
  payment_status?: string | null;
  customer?: string | { id?: string } | null;
  metadata?: Record<string, string> | null;
}

export interface SubscriptionPriceLike {
  lookup_key?: string | null;
  product?: string | { id?: string; metadata?: Record<string, string> | null } | null;
}

export interface SubscriptionLike {
  id?: string | null;
  status?: string | null;
  customer?: string | { id?: string } | null;
  metadata?: Record<string, string> | null;
  items?: {
    data?: Array<{
      price?: SubscriptionPriceLike | null;
    }>;
  } | null;
}

export interface SubscriptionLifecycleUpdate {
  nonprofitId: string | null;
  customerId: string | null;
  planType: string | null;
  resolvedPlanTier: string | null;
  subscriptionStatus: NormalizedSubscriptionStatus;
}

export type ConfirmableUpgrade =
  | { ok: true; upgrade: PlanUpgrade }
  | {
      ok: false;
      reason:
        'not_subscription' | 'not_complete' | 'not_paid' | 'donation' | 'no_org' | 'unknown_plan';
    };

/** Stripe sends `customer` as an id or an expanded object. */
export function customerIdOf(customer: CheckoutSessionLike['customer']): string | null {
  if (typeof customer === 'string' && customer.trim().length > 0) return customer.trim();
  if (customer && typeof customer === 'object' && typeof customer.id === 'string') {
    const trimmed = customer.id.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

/** Resolve canonical plan tier from a Stripe price lookup key (`plus_monthly`, `pro_annual`, ...). */
export function tierFromLookupKey(lookupKey: string | null | undefined): string | null {
  const key = typeof lookupKey === 'string' ? lookupKey.trim().toLowerCase() : '';
  if (!key) return null;
  if (key === 'plus_monthly' || key === 'plus_annual') return 'plus';
  if (key === 'pro_monthly' || key === 'pro_annual') return 'pro';
  if (key === 'pro_max_monthly' || key === 'pro_max_annual') return 'pro_max';
  return null;
}

/** Map Stripe subscription statuses onto `nonprofits.subscription_status`. */
export function normalizeStripeSubscriptionStatus(
  rawStatus: string | null | undefined,
): NormalizedSubscriptionStatus {
  const status = typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : '';
  if (status === 'active') return 'active';
  if (status === 'trialing') return 'trialing';
  if (status === 'past_due') return 'past_due';
  if (status === 'unpaid') return 'unpaid';
  if (status === 'canceled' || status === 'incomplete_expired') return 'canceled';
  return 'inactive';
}

/** Extract an unexpanded product id from the first subscription item when lookup_key is absent. */
export function unexpandedSubscriptionProductId(sub: SubscriptionLike): string | null {
  const price = sub.items?.data?.[0]?.price;
  if (!price || tierFromLookupKey(price.lookup_key)) return null;
  if (typeof price.product === 'string' && price.product.trim().length > 0) {
    return price.product.trim();
  }
  return null;
}

/**
 * Resolve the database update implied by a `customer.subscription.updated` event.
 *
 * Priority for plan tier (because Customer Portal plan switches mutate `items.data[0].price`
 * without rewriting `subscription.metadata.plan_tier`):
 *   1. `items.data[0].price.lookup_key`
 *   2. Expanded `items.data[0].price.product.metadata.tier`
 *   3. `productTierFallback` (fetched by caller when `price.product` was an id string)
 *   4. `subscription.metadata.plan_tier`
 *
 * Returns `null` for recurring donations, unidentifiable orgs, or incomplete pre-payment
 * subscriptions so an unpaid checkout attempt never promotes an org.
 */
export function resolveSubscriptionLifecycleUpdate(
  sub: SubscriptionLike,
  productTierFallback?: string | null,
): SubscriptionLifecycleUpdate | null {
  const metadata = sub.metadata ?? {};
  if (metadata.payment_kind === 'donation') return null;

  const nonprofitId =
    typeof metadata.nonprofit_id === 'string' && metadata.nonprofit_id.trim().length > 0
      ? metadata.nonprofit_id.trim()
      : null;
  const customerId = customerIdOf(sub.customer);
  if (!nonprofitId && !customerId) return null;

  const subscriptionStatus = normalizeStripeSubscriptionStatus(sub.status);
  if (subscriptionStatus === 'inactive') return null;

  const firstPrice = sub.items?.data?.[0]?.price;
  const fromLookup = tierFromLookupKey(firstPrice?.lookup_key);
  const expandedProdTier =
    firstPrice?.product &&
    typeof firstPrice.product === 'object' &&
    typeof firstPrice.product.metadata?.tier === 'string'
      ? firstPrice.product.metadata.tier.trim().toLowerCase()
      : '';
  const fromExpandedProd = SELLABLE_PLAN_TIERS.has(expandedProdTier) ? expandedProdTier : null;
  const normalizedFallback =
    typeof productTierFallback === 'string' ? productTierFallback.trim().toLowerCase() : '';
  const fromFetchedProd = SELLABLE_PLAN_TIERS.has(normalizedFallback) ? normalizedFallback : null;
  const metaTier =
    typeof metadata.plan_tier === 'string' ? metadata.plan_tier.trim().toLowerCase() : '';
  const fromMeta = SELLABLE_PLAN_TIERS.has(metaTier) ? metaTier : null;

  const resolvedPlanTier = fromLookup ?? fromExpandedProd ?? fromFetchedProd ?? fromMeta;

  let planType: string | null = null;
  if (subscriptionStatus === 'canceled') {
    planType = 'free';
  } else if (resolvedPlanTier) {
    planType = resolvedPlanTier;
  }

  return {
    nonprofitId,
    customerId,
    planType,
    resolvedPlanTier,
    subscriptionStatus,
  };
}

/**
 * The upgrade a session proves, read strictly: a finished subscription
 * checkout that is paid (or a trial that needs no payment), is not a
 * recurring donation, names an org, and names a plan we sell. Pure.
 */
export function readConfirmableUpgrade(session: CheckoutSessionLike): ConfirmableUpgrade {
  if (session.mode !== 'subscription') return { ok: false, reason: 'not_subscription' };
  if (session.status !== 'complete') return { ok: false, reason: 'not_complete' };
  const paid =
    session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
  if (!paid) return { ok: false, reason: 'not_paid' };
  const metadata = session.metadata ?? {};
  if (metadata.payment_kind === 'donation') return { ok: false, reason: 'donation' };
  const nonprofitId = typeof metadata.nonprofit_id === 'string' ? metadata.nonprofit_id.trim() : '';
  if (!nonprofitId) return { ok: false, reason: 'no_org' };
  const planTier = typeof metadata.plan_tier === 'string' ? metadata.plan_tier.trim() : '';
  if (!SELLABLE_PLAN_TIERS.has(planTier)) return { ok: false, reason: 'unknown_plan' };
  return {
    ok: true,
    upgrade: { nonprofitId, planTier, customerId: customerIdOf(session.customer) },
  };
}

/** Write the paid plan onto the org. Throws on a database error so callers fail closed. */
export async function applyPlanUpgrade(client: WriterClient, upgrade: PlanUpgrade): Promise<void> {
  const { error } = await client
    .from('nonprofits')
    .update({
      plan_type: upgrade.planTier,
      stripe_customer_id: upgrade.customerId,
      subscription_status: 'active',
    })
    .eq('id', upgrade.nonprofitId);
  if (error) throw new Error(`subscription checkout upgrade failed: ${error.message}`);
}

/** Apply a `customer.subscription.updated` lifecycle change onto `public.nonprofits`. */
export async function applySubscriptionLifecycleUpdate(
  client: WriterClient,
  update: SubscriptionLifecycleUpdate,
): Promise<void> {
  if (update.nonprofitId) {
    const { error } = await client
      .from('nonprofits')
      .update({
        subscription_status: update.subscriptionStatus,
        ...(update.planType !== null ? { plan_type: update.planType } : {}),
        ...(update.customerId ? { stripe_customer_id: update.customerId } : {}),
      })
      .eq('id', update.nonprofitId);
    if (error) {
      throw new Error(`subscription lifecycle sync failed: ${error.message}`);
    }
    return;
  }

  if (update.customerId) {
    const { error } = await client
      .from('nonprofits')
      .update({
        subscription_status: update.subscriptionStatus,
        ...(update.planType !== null ? { plan_type: update.planType } : {}),
      })
      .eq('stripe_customer_id', update.customerId);
    if (error) {
      throw new Error(`subscription lifecycle sync failed: ${error.message}`);
    }
  }
}
