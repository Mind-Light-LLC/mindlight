// Compliance spine — the ship gate shared by every rule corpus.
//
// A rule is not usable because an agent transcribed it from a website. It is
// usable when a human has opened the cited source and stamped `verifiedOn`.
// Until then the corpus throws rather than quietly driving a deadline.
//
// The paranoia is earned: the IRS's own BMF legend still describes
// FILING_REQ_CD 02 as "income less than $25,000" when the 990-N threshold has
// been $50,000 since 2010. Even primary sources go stale.

import type { RuleAuthority } from './types.ts';

/**
 * Throws while any authority in `authorities` is unverified.
 *
 * Call this at the boundary where a derived obligation would reach a human —
 * a UI surface, an alert, a Phil answer. Do NOT call it inside the derivation
 * itself: deriving is useful for tests and analysis before anyone has verified
 * anything, and the engines are pure so the derivation cannot leak on its own.
 */
export function assertAuthoritiesVerified(
  authorities: Record<string, RuleAuthority>,
  corpusLabel: string,
): void {
  const unverified = Object.entries(authorities)
    .filter(([, a]) => a.verifiedOn === null)
    .map(([k]) => k);
  if (unverified.length > 0) {
    throw new Error(
      `compliance: refusing to surface derived obligations from the ${corpusLabel} corpus — ` +
        `${unverified.length} unverified rule authorities (${unverified.join(', ')}). A human ` +
        `must check each cited source and stamp verifiedOn before this drives anything a ` +
        `nonprofit sees.`,
    );
  }
}
