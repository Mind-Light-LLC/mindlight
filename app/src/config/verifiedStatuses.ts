/**
 * Nonprofit verification statuses that count as "verified" anywhere the app
 * renders a verified mark or unlocks giving. Mirrors
 * DONATION_VERIFIED_STATUSES in supabase/functions/_shared/donationEligibility.ts
 * (duplicated on purpose: browser and Edge cannot share modules).
 *
 * The nonprofits check constraint allows only: unverified | email_verified |
 * phone_verified | document_verified | fully_verified. A plain 'verified'
 * value cannot exist in data, so checks against it never fire.
 *
 * THIS IS THE CANONICAL SET FOR THE BROWSER, and every browser surface that
 * asks "is this org verified?" must route through it rather than comparing the
 * column to a literal. Three runtimes hold a copy (browser here, Edge in
 * `donationEligibility.ts`, Expo in `mobile/lib/verifiedStatuses.ts`) because
 * none of them can import from the others. Until 2026-08-18 the only thing
 * keeping the copies equal was a comment in each one saying "change one, change
 * all three"; `verifiedStatuses.test.ts` now reads the other two off disk and
 * fails when they drift, so the mirror is checked rather than asserted.
 */
export const VERIFIED_NONPROFIT_STATUSES = ['document_verified', 'fully_verified'] as const;

export function isVerifiedNonprofitStatus(status: string | null | undefined): boolean {
  return (VERIFIED_NONPROFIT_STATUSES as readonly string[]).includes(
    (status ?? '').trim().toLowerCase(),
  );
}
