/**
 * Pure landing decision for the Home surface.
 *
 * Order matters: loading wins over everything so the surface never flashes a
 * resolved state before the trail query settles; error keeps the spine
 * composition (which carries the Retry affordance) instead of pretending the
 * org is empty.
 *
 * An empty org, and a first session, land on 'org-record' (the five-object
 * perceive snapshot). Established orgs land on 'spine' (Today briefing).
 * Loading still wins so the Trail cannot flash empty before the record.
 */

export type HomeLanding = 'loading' | 'error' | 'org-record' | 'spine';

export interface DeriveHomeLandingInput {
  loading: boolean;
  error: boolean;
  isEmpty: boolean;
  /** First session, or an empty Trail: Home is the Org Record, not the spine. */
  openOrgRecord?: boolean;
}

export function deriveHomeLanding(input: DeriveHomeLandingInput): HomeLanding {
  if (input.loading) return 'loading';
  if (input.error) return 'error';
  if (input.openOrgRecord) return 'org-record';
  return 'spine';
}
