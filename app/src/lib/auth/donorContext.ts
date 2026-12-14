import {
  hasDashboardWorkspace,
  resolveDashboardUrlFromProfile,
  type ProfileLike,
} from './personaNavigation';

/**
 * Donor-context policy: contexts are explicit, never implicit.
 *
 * A donor context exists when the profile says donor (`user_type` or the
 * create-account door choice in `account_intent`) or when at least one
 * completed donation exists (resolved asynchronously by the caller). A
 * nonprofit admin or volunteer without those signals has NO giving surface
 * anywhere. Nothing here weights or gates by tier, payment, or partnership.
 */

export type DonorContextState = 'donor' | 'none' | 'unknown';

/** Sync signal from profile fields only (navbar gating, fast path). */
export function profileGrantsDonorContext(profile: ProfileLike): boolean {
  return profile?.user_type === 'donor' || profile?.account_intent === 'donor';
}

/**
 * Full resolution. `hasCompletedDonation` is null while the donation probe
 * has not finished; callers treat 'unknown' as still loading.
 */
export function resolveDonorContextState(input: {
  user: { id: string } | null | undefined;
  profile: ProfileLike;
  hasCompletedDonation: boolean | null;
}): DonorContextState {
  if (!input.user) return 'none';
  if (profileGrantsDonorContext(input.profile)) return 'donor';
  if (input.hasCompletedDonation === null) return 'unknown';
  return input.hasCompletedDonation ? 'donor' : 'none';
}

/** Where signed-in users without donor context land instead of /giving. */
export function resolveNonDonorRedirect(profile: ProfileLike): string {
  return hasDashboardWorkspace(profile) ? resolveDashboardUrlFromProfile(profile) : '/map';
}
