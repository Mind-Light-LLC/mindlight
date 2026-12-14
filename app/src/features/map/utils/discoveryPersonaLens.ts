import { hasDashboardWorkspace } from '@lib/auth/personaNavigation';
import type { DiscoveryNonprofit } from '../types';

/**
 * Discovery map persona lens. One globe, one truth, three lenses: a lens may
 * change chrome (button labels), a user-changeable filter DEFAULT, and a
 * viewer-local affordance (the followed-org ring). It must NEVER change
 * marker data, ordering, priority, density tiers, collision, or scores.
 * Donor and nonprofit surfaces render with a null lens and stay byte-for-byte
 * unchanged. Pure, Mapbox-free, context-free.
 */
export type DiscoveryPersonaLens = 'funder';

/**
 * Resolve the viewer's discovery lens from the loose profile record
 * `useProfile()` returns (same posture as `hasDashboardWorkspace`).
 *
 * 'funder' iff `profiles.account_intent === 'funder'` AND the viewer has no
 * nonprofit workspace. Workspace always wins: a nonprofit member with funder
 * intent gets the dashboard chrome, never the funder lens (mirrors the
 * persona-landing-routing precedence). Signed-out (null profile) is null.
 * `account_intent` is a free signup door choice, never an entitlement, and
 * never a ranking input.
 */
export function resolveDiscoveryPersonaLens(
  profile: Record<string, unknown> | null,
): DiscoveryPersonaLens | null {
  if (!profile) return null;
  if (profile.account_intent !== 'funder') return null;
  if (hasDashboardWorkspace(profile)) return null;
  return 'funder';
}

/**
 * Is this map item one of the viewer's followed organizations?
 *
 * HQ pins only: follows are orgs, so event and campaign projections hosted by
 * a followed org never match. `saved_nonprofits.nonprofit_id` stores
 * `nonprofits.id`, while `public_map_items` projections may carry the host
 * org id in `profileRouteNonprofitId`, so both ids are checked.
 */
export function isFollowedDiscoveryItem(
  nonprofit: DiscoveryNonprofit,
  followedIds: ReadonlySet<string>,
): boolean {
  if (followedIds.size === 0) return false;
  if (nonprofit.mapItemType === 'event' || nonprofit.mapItemType === 'campaign') return false;
  if (nonprofit.profileRouteNonprofitId && followedIds.has(nonprofit.profileRouteNonprofitId)) {
    return true;
  }
  return followedIds.has(nonprofit.id);
}
