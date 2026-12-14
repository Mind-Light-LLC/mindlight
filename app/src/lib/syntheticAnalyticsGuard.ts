/**
 * Synthetic accounts are never counted in product analytics.
 *
 * The hourly Phil loop proof (approved 2026-12-02) and the smoke monitors sign in
 * as synthetic users. The seed scripts mark them `is_synthetic: true` in auth
 * metadata (scripts/smoke/lib/loopProofAccounts.mjs, setup-smoke-user.mjs,
 * conformance/setup-identities.mjs). Their pageviews, clicks and events would
 * otherwise land in PostHog next to real people and inflate every usage number.
 *
 * On every auth change with a signed-in user, this turns PostHog capture off for
 * a synthetic account and restores it for a real one. Anonymous and signed-out
 * states keep the current choice, so a synthetic session that signs out does not
 * start counting its next page load.
 *
 * This is an analytics switch, never an authorization check: the metadata is
 * self-editable, and the most a user can do with it is stop counting themselves.
 * The database side uses the org marker instead (public.is_synthetic_org,
 * migration 20261202014906).
 */
import { onAuthStateChangeAuth } from '@api/domains/auth';
import { setSyntheticAnalyticsSession } from './monitoring';

interface MarkedUser {
  user_metadata?: unknown;
  app_metadata?: unknown;
}

interface Subscription {
  data: { subscription: { unsubscribe: () => void } };
}

type Subscribe = (
  callback: (event: string, session: { user?: MarkedUser | null } | null) => void,
) => Subscription;

const flagged = (metadata: unknown): boolean =>
  typeof metadata === 'object' &&
  metadata !== null &&
  (metadata as Record<string, unknown>).is_synthetic === true;

export const isSyntheticAccount = (user: MarkedUser | null | undefined): boolean =>
  Boolean(user) && (flagged(user?.user_metadata) || flagged(user?.app_metadata));

/** Start watching auth state. Returns the unsubscribe function. */
export const startSyntheticAnalyticsGuard = (
  subscribe: Subscribe = onAuthStateChangeAuth,
  apply: (isSynthetic: boolean) => void = setSyntheticAnalyticsSession,
): (() => void) => {
  const { data } = subscribe((_event, session) => {
    const user = session?.user;
    if (!user) return;
    apply(isSyntheticAccount(user));
  });
  return () => data.subscription.unsubscribe();
};
