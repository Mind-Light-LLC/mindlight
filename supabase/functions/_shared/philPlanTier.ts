export type PhilPlanTier = 'free' | 'plus' | 'pro' | 'verified';

const PLAN_TIER_ALIASES: Record<string, PhilPlanTier> = {
  free: 'free',
  discovery: 'free',
  plus: 'plus',
  pro: 'pro',
  pro_max: 'verified',
  verified: 'verified',
  verified_partner: 'verified',
  os: 'verified',
  enterprise: 'verified',
};

const PLAN_TIER_RANK: Record<PhilPlanTier, number> = {
  free: 0,
  plus: 1,
  pro: 2,
  verified: 3,
};

const canonicalize = (planType: string | null | undefined): string =>
  String(planType || '')
    .trim()
    .toLowerCase();

export const normalizePhilPlanTier = (planType: string | null | undefined): PhilPlanTier =>
  PLAN_TIER_ALIASES[canonicalize(planType)] || 'free';

export const meetsPhilPlanTier = (
  currentTier: string | null | undefined,
  minimumTier: PhilPlanTier,
) => PLAN_TIER_RANK[normalizePhilPlanTier(currentTier)] >= PLAN_TIER_RANK[minimumTier];

/**
 * False only for a non-empty plan_type this map has never heard of. An absent
 * plan_type is a normal new-org state rather than drift, so it reads as known.
 * Callers use this to tell a deliberate skip apart from a value we cannot
 * interpret, which is the difference between staying quiet and warning.
 */
export const isKnownPlanType = (planType: string | null | undefined): boolean => {
  const canonical = canonicalize(planType);
  if (!canonical) return true;
  return Object.prototype.hasOwnProperty.call(PLAN_TIER_ALIASES, canonical);
};

/**
 * Every raw plan_type value that resolves to `minimumTier` or above, for
 * DB-side filters that cannot run a predicate per row.
 */
export const plansAtOrAbove = (minimumTier: PhilPlanTier): string[] =>
  Object.keys(PLAN_TIER_ALIASES).filter(
    (planType) => PLAN_TIER_RANK[PLAN_TIER_ALIASES[planType]] >= PLAN_TIER_RANK[minimumTier],
  );
