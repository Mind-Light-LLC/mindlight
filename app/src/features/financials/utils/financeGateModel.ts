/**
 * Pure selector for the Finance verification gate strip.
 *
 * Derives "are donations live, and if not, why" from verification state and
 * Stripe Connect state ONLY. Score and gate integrity (non-negotiable):
 * plan_type, payment, and partnership must never feed this state, and
 * verification is free; the strip never renders upsell copy.
 *
 * Missing inputs (undefined) mean the caller holds a partial nonprofit row;
 * the selector reports known: false and the strip renders nothing rather
 * than guessing. A null value is a real database value (for example no
 * Stripe account yet) and is evaluated normally.
 */

export type FinanceGateReason =
  'not_verified' | 'verification_in_progress' | 'no_connect_account' | 'charges_disabled' | null;

export interface FinanceGateInput {
  verificationStatus?: string | null;
  chargesEnabled?: boolean | null;
  stripeAccountId?: string | null;
}

export interface FinanceGateState {
  donationsLive: boolean;
  reason: FinanceGateReason;
  nextStepLabel: string | null;
  /** False when a needed input is missing; the strip renders nothing. */
  known: boolean;
}

/**
 * The donations CHECK constraint allows unverified, email_verified,
 * phone_verified, document_verified, fully_verified; runtime also writes
 * in_review and pending_review. Only fully_verified counts as verified;
 * in_review and pending_review map to verification_in_progress; every other
 * value (including the partial-step statuses) maps to not_verified.
 */
const IN_PROGRESS_STATUSES = new Set(['in_review', 'pending_review']);
const VERIFIED_STATUS = 'fully_verified';

const UNKNOWN_STATE: FinanceGateState = {
  donationsLive: false,
  reason: null,
  nextStepLabel: null,
  known: false,
};

export function deriveFinanceGateState(input: FinanceGateInput): FinanceGateState {
  const { verificationStatus, chargesEnabled, stripeAccountId } = input;

  if (verificationStatus === undefined) return UNKNOWN_STATE;

  if (verificationStatus !== VERIFIED_STATUS) {
    const inProgress =
      typeof verificationStatus === 'string' && IN_PROGRESS_STATUSES.has(verificationStatus);
    return {
      donationsLive: false,
      reason: inProgress ? 'verification_in_progress' : 'not_verified',
      nextStepLabel: inProgress ? 'View verification status' : 'Start verification',
      known: true,
    };
  }

  if (stripeAccountId === undefined) return UNKNOWN_STATE;

  if (!stripeAccountId) {
    return {
      donationsLive: false,
      reason: 'no_connect_account',
      nextStepLabel: 'Connect a payout account',
      known: true,
    };
  }

  if (chargesEnabled === undefined) return UNKNOWN_STATE;

  if (chargesEnabled !== true) {
    return {
      donationsLive: false,
      reason: 'charges_disabled',
      nextStepLabel: 'Finish payout account setup',
      known: true,
    };
  }

  return { donationsLive: true, reason: null, nextStepLabel: null, known: true };
}
