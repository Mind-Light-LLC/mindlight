/** Normalize DB plan_type values → canonical plan ID ('free' | 'pro' | 'pro_max').
 *  Legacy 'verified' / 'verified_partner' plans map to Pro Max (same tier
 *  limits per tier-limits.manifest.json aliases). */
export const normalizePlanId = (planType) => {
  if (planType === 'verified' || planType === 'verified_partner') return 'pro_max';
  return planType || 'free';
};
