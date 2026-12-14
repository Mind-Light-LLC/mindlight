/**
 * Pure view-model builder for the workspace Verification page.
 *
 * Score-integrity invariant (non-negotiable): billing tier, paid plans, and
 * commercial relationships are not inputs to this module and must never appear
 * in it. Status, step ordering, gates, and the score derive only from
 * verification fields, the computed trust snapshot, and map presence. A
 * string-level guard test enforces this at the source level.
 *
 * This module is read-only with respect to gates: WS2 of donations v1 owns
 * enforcement. Gate copy states requirements, not enforcement claims.
 */
import { VERIFIED_NONPROFIT_STATUSES } from '@config/verifiedStatuses';

export type VerificationStepId =
  'claimed' | 'email_verified' | 'phone_verified' | 'document_verified' | 'fully_verified';

export type VerificationStepState = 'complete' | 'current' | 'todo';

export type VerificationStep = {
  id: VerificationStepId;
  label: string;
  state: VerificationStepState;
  /** Rendered only inside UtilityTooltip (quiet-surface rule). */
  unlocks: string;
  /** A '/'-prefixed router path, or a dashboard tab id for setDashboardTab. */
  actionHref: string | null;
};

export type GateReadout = {
  enabled: boolean;
  /** Exact unmet requirements, derived from real flags. */
  reasons: string[];
};

export type VerificationScore =
  { earned: true; trustTier: number; computedAt: string } | { earned: false };

export type VerificationSurfaceModel = {
  /** Presented status: raw verification_status; unknown values coerce to 'unverified'. */
  status: string;
  /** Fixed canonical ladder order; never re-sorted by any input. */
  steps: VerificationStep[];
  donations: GateReadout;
  publicVisibility: GateReadout;
  score: VerificationScore;
};

/**
 * Subset of the nonprofit row this surface reads. allow_donations is read
 * tolerantly: the live donate path selects it while the generated DB types do
 * not carry the column, so an absent value reads as off (fail-closed display).
 */
export type NonprofitVerificationFields = {
  id: string | null;
  verification_status: string | null;
  allow_donations: boolean | null;
  charges_enabled: boolean | null;
  stripe_account_id: string | null;
  ein: string | null;
  status: string | null;
};

export type TrustSnapshotInput = { trust_tier: number; computed_at: string };

export type MapPresenceInput = { is_published: boolean };

export type VerificationSurfaceInput = {
  nonprofit: NonprofitVerificationFields;
  trustSnapshot: TrustSnapshotInput | null;
  mapPresence: MapPresenceInput | null;
};

const STEP_LADDER: readonly VerificationStepId[] = [
  'claimed',
  'email_verified',
  'phone_verified',
  'document_verified',
  'fully_verified',
];

const STEP_LABELS: Record<VerificationStepId, string> = {
  claimed: 'Workspace claimed',
  email_verified: 'Email verified',
  phone_verified: 'Phone verified',
  document_verified: '501c3 document verified',
  fully_verified: 'Fully verified',
};

const STEP_UNLOCKS: Record<VerificationStepId, string> = {
  claimed: 'Your organization is claimed and this workspace is active.',
  email_verified: 'Confirms a reachable contact and opens the next verification steps.',
  phone_verified: 'Adds a second contact check on the way to document review.',
  document_verified: 'Your 501c3 document passes review, a requirement for public visibility.',
  fully_verified: 'Completes the requirements the donate button and full public visibility need.',
};

/**
 * Stored CHECK-constraint values map onto how far the presentation ladder is
 * complete. 'claimed' is presentation-only (index 0): it is complete whenever
 * the org row exists, because this page only renders inside a claimed
 * workspace. Unknown stored values, including the legacy wizard's
 * out-of-contract 'in_review', present as the unverified ladder; no step is
 * ever invented for them.
 */
const KNOWN_STATUS_COMPLETION: Record<string, number> = {
  unverified: 0,
  email_verified: 1,
  phone_verified: 2,
  document_verified: 3,
  fully_verified: 4,
};

function stepActionHref(id: VerificationStepId, nonprofitId: string | null): string | null {
  if (id === 'claimed') return null;
  if (id === 'email_verified' || id === 'phone_verified') {
    return nonprofitId ? `/workspace-verification/${nonprofitId}?legacy=1` : null;
  }
  return 'settings:security';
}

export function buildVerificationSurfaceModel(
  input: VerificationSurfaceInput,
): VerificationSurfaceModel {
  const { nonprofit, trustSnapshot, mapPresence } = input;

  const rawStatus = nonprofit.verification_status;
  const statusKnown = rawStatus != null && rawStatus in KNOWN_STATUS_COMPLETION;
  const status = statusKnown && rawStatus != null ? rawStatus : 'unverified';
  const completedThrough =
    statusKnown && rawStatus != null ? KNOWN_STATUS_COMPLETION[rawStatus] : 0;

  const steps: VerificationStep[] = STEP_LADDER.map((id, index) => ({
    id,
    label: STEP_LABELS[id],
    state:
      index <= completedThrough ? 'complete' : index === completedThrough + 1 ? 'current' : 'todo',
    unlocks: STEP_UNLOCKS[id],
    actionHref: stepActionHref(id, nonprofit.id),
  }));

  const donationsReasons: string[] = [];
  // Matches the server-side donation gate (_shared/donationEligibility.ts):
  // an IRS-confirmed 501(c)(3) reaches `document_verified` and can receive gifts.
  // Read from the canonical constant rather than re-listing the statuses here,
  // so this readout cannot drift into promising a donate path the server refuses.
  if (!(VERIFIED_NONPROFIT_STATUSES as readonly string[]).includes(status)) {
    donationsReasons.push('Verified 501(c)(3) status is required.');
  }
  if (!nonprofit.stripe_account_id || nonprofit.charges_enabled !== true) {
    donationsReasons.push('Stripe charges are not enabled for this organization.');
  }
  if (nonprofit.allow_donations !== true) {
    donationsReasons.push('Donations are switched off for this organization.');
  }

  const visibilityReasons: string[] = [];
  if (!mapPresence) {
    visibilityReasons.push('No published map presence.');
  } else if (!mapPresence.is_published) {
    visibilityReasons.push('Map presence exists but is not published.');
  }
  if (nonprofit.status != null && nonprofit.status !== 'active') {
    visibilityReasons.push(`Organization status is ${nonprofit.status}.`);
  }

  const score: VerificationScore = trustSnapshot
    ? {
        earned: true,
        trustTier: trustSnapshot.trust_tier,
        computedAt: trustSnapshot.computed_at,
      }
    : { earned: false };

  return {
    status,
    steps,
    donations: { enabled: donationsReasons.length === 0, reasons: donationsReasons },
    publicVisibility: { enabled: visibilityReasons.length === 0, reasons: visibilityReasons },
    score,
  };
}
