/**
 * Donation eligibility gate, shared by every server path that creates a donation
 * charge (stripe-api `donation-checkout` / `payment-intent` / `quick-donation`
 * and donate-public). A nonprofit may receive donations only when ALL hold:
 *
 *   - allow_donations === true     explicit per-org switch (defaults false)
 *   - stripe_account_id present    a connected account to route funds to
 *   - charges_enabled === true     Stripe Connect onboarding complete
 *   - verification_status verified the locked launch posture: only verified orgs
 *                                  may take money
 *
 * This centralizes the gate so no donation entry point can forget it. The error
 * message is intentionally generic so it can be surfaced to anonymous donors
 * without leaking which condition failed.
 *
 * To change the verification bar, edit DONATION_VERIFIED_STATUSES (a product
 * decision, aligned with the verification-gated-donations posture).
 *
 * THIS LIST IS THE CANONICAL VERIFICATION BAR, because this is the layer that
 * actually refuses a charge; the other two runtimes only decide what a visitor
 * is told. The browser mirrors it in `src/config/verifiedStatuses.ts` and the
 * Expo app in `mobile/lib/verifiedStatuses.ts`, duplicated because neither can
 * import a Deno module. Changing the bar here means changing both, and
 * `src/config/verifiedStatuses.test.ts` reads this file to make that a failure
 * rather than an oversight: the client once tested for a plain 'verified' that
 * this list has never contained, which would have shown donate-eligible copy on
 * an org the server rejects.
 */

export const DONATION_VERIFIED_STATUSES = ['document_verified', 'fully_verified'] as const;

export const DONATIONS_UNAVAILABLE_MESSAGE = 'Donations are not available for this organization.';

/** The nonprofit columns every caller must select to run the gate. */
export const DONATION_ELIGIBILITY_COLUMNS =
  'stripe_account_id, charges_enabled, allow_donations, verification_status';

export interface DonationEligibilityRow {
  stripe_account_id?: string | null;
  charges_enabled?: boolean | null;
  allow_donations?: boolean | null;
  verification_status?: string | null;
}

/**
 * The payment rail on its own: a connected account that can take charges, on
 * a verified org. Ticket sales use this, because they move money to the org
 * exactly as a gift does but are not governed by the donations switch. Before
 * 2026-10-08 the ticket paths checked only that `stripe_account_id` was set,
 * so an unverified org mid-onboarding could put tickets on sale that the
 * charge then failed on, or take money the verification posture forbids.
 */
export function nonprofitCanAcceptPayments(np: DonationEligibilityRow | null | undefined): boolean {
  if (!np) return false;
  if (!np.stripe_account_id || np.charges_enabled !== true) return false;
  return (DONATION_VERIFIED_STATUSES as readonly string[]).includes(
    String(np.verification_status || ''),
  );
}

export function nonprofitCanReceiveDonations(
  np: DonationEligibilityRow | null | undefined,
): boolean {
  if (!np) return false;
  if (np.allow_donations !== true) return false;
  return nonprofitCanAcceptPayments(np);
}

/**
 * Throws DONATIONS_UNAVAILABLE_MESSAGE unless the nonprofit may receive
 * donations. Declared as an assertion so callers can use the row as non-null
 * afterwards.
 */
export function assertNonprofitCanReceiveDonations(
  np: DonationEligibilityRow | null | undefined,
): asserts np {
  if (!nonprofitCanReceiveDonations(np)) {
    throw new Error(DONATIONS_UNAVAILABLE_MESSAGE);
  }
}

export const PAYMENTS_UNAVAILABLE_MESSAGE =
  'This organization cannot take payments yet. Please try again later.';

/** Throws PAYMENTS_UNAVAILABLE_MESSAGE unless the org's payment rail is live. */
export function assertNonprofitCanAcceptPayments(
  np: DonationEligibilityRow | null | undefined,
): asserts np {
  if (!nonprofitCanAcceptPayments(np)) {
    throw new Error(PAYMENTS_UNAVAILABLE_MESSAGE);
  }
}
