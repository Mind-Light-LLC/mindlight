/**
 * @module features/settings/giving/givingModel
 *
 * Reads the giving-relevant fields off the workspace nonprofit record. Payout
 * readiness mirrors the settings snapshot rule (`stripe_account_id` present AND
 * `charges_enabled`) so the Giving panel and the rest of Settings agree.
 */

export type GivingOrgInfo = {
  nonprofitId: string | null;
  orgName: string | null;
  ein: string | null;
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  /** True once Stripe Connect is live and can accept charges. */
  payoutsConnected: boolean;
  /** The per-org donations switch (`nonprofits.allow_donations`, defaults false). */
  allowDonations: boolean;
  /** `nonprofits.verification_status`; donations need document_verified or fully_verified. */
  verificationStatus: string | null;
  /**
   * Postal address of the organization, as a donor acknowledgment must carry it.
   * Prefers the single `mailing_address` field and falls back to composing the
   * city / state / postal_code parts, because both shapes exist in the wild.
   */
  mailingAddress: string | null;
  /** `nonprofits.contact_email`. The address a donor would reply to. */
  contactEmail: string | null;
  /** e.g. `03` for a 501(c)(3). Null when the org has never been classified. */
  irsSubsection: string | null;
};

function readString(
  record: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const value = record?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Composes a postal address from the parts the org record carries. Returns null
 * unless BOTH a street line and a locality are present: a bare "Oakland" is not
 * an address a donor acknowledgment can stand on, and reporting it as one on
 * file is the failure mode this whole panel exists to avoid.
 */
function readMailingAddress(record: Record<string, unknown> | null | undefined): string | null {
  const single = readString(record, 'mailing_address');
  if (single) return single;

  const city = readString(record, 'city');
  const state = readString(record, 'state');
  const postal = readString(record, 'postal_code');
  if (!city || !(state || postal)) return null;

  const locality = [city, state].filter(Boolean).join(', ');
  return [locality, postal].filter(Boolean).join(' ');
}

export function readGivingOrgInfo(
  nonprofit: Record<string, unknown> | null | undefined,
): GivingOrgInfo {
  const stripeAccountId = readString(nonprofit, 'stripe_account_id');
  const chargesEnabled = nonprofit?.charges_enabled === true;
  return {
    nonprofitId: readString(nonprofit, 'id'),
    orgName: readString(nonprofit, 'name'),
    ein: readString(nonprofit, 'ein'),
    stripeAccountId,
    chargesEnabled,
    payoutsConnected: Boolean(stripeAccountId) && chargesEnabled,
    allowDonations: nonprofit?.allow_donations === true,
    verificationStatus: readString(nonprofit, 'verification_status'),
    mailingAddress: readMailingAddress(nonprofit),
    contactEmail: readString(nonprofit, 'contact_email'),
    irsSubsection: readString(nonprofit, 'irs_subsection'),
  };
}

/** Masks a Stripe account id for display (e.g. `acct_1A2…WxYz`). */
export function maskStripeAccountId(accountId: string | null): string | null {
  if (!accountId) return null;
  if (accountId.length <= 10) return accountId;
  return `${accountId.slice(0, 7)}…${accountId.slice(-4)}`;
}
