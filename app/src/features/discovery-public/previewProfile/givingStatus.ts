/**
 * The donation gate, extracted from `previewProfileModel` on 2026-09-02.
 *
 * Split for a reason worth stating: the model file crossed the 300 effective
 * line soft target, and this is the seam that carries a whole concept rather
 * than a convenient slice. Everything here answers one question, whether an
 * organization can take a gift right now, and nothing here reads brand, tier
 * or plan, because none of those may move that decision.
 *
 * `previewProfileModel` re-exports all of this, so every existing importer is
 * unchanged.
 */
import { isVerifiedNonprofitStatus } from '@config/verifiedStatuses';
import { safeExternalHref } from '@lib/url/safeExternalHref';

export type GivingState = 'unverified' | 'claimed' | 'verified';

export interface GivingStatusInput {
  verification_status?: string | null;
  owner_id?: string | null;
  charges_enabled?: boolean | null;
  allow_donations?: boolean | null;
  /** The org's own donate page, as published on their site. */
  donation_url?: string | null;
}

export interface GivingStatus {
  state: GivingState;
  canDonate: boolean;
  /** Short label for the trust pill. */
  pillLabel: string;
  /**
   * One line explaining the giving state to a visitor.
   *
   * This is now read AT THE POINT OF ACTION rather than as a paragraph under the
   * button: when `canDonate` is false it is the donate control's own tooltip, on
   * hover and on keyboard focus, so the refusal and its reason arrive together
   * with the thing that is refusing. When giving is open it is the reassurance
   * printed beneath the action row.
   */
  gateNote: string;
  /**
   * The organization's OWN donate page, set only when giving cannot happen
   * through Mind Light.
   *
   * Giving through us needs a verified org with live Stripe charges, which is
   * four organizations out of 629. For everyone else the donate control used to
   * be inert, while 277 of those same organizations publish a perfectly good
   * donate page of their own that we already store in `donation_url`. Sending
   * the visitor there is strictly better than refusing them, as long as the
   * control says where it is going: this is a hand-off, not a gift we processed,
   * so nothing here may claim our 0% fee or our receipt.
   *
   * Null when `canDonate` is true, because our own flow wins when it is open,
   * and null when the org has published no donate page, which is the only case
   * that still refuses.
   */
  externalDonationUrl: string | null;
}

/** An http(s) donate link, or null. Anything else is not a destination. */
function safeDonationUrl(raw: string | null | undefined): string | null {
  return safeExternalHref(raw) ?? null;
}

/**
 * The donation gate. canDonate requires a verified org with charges enabled and
 * donations not explicitly switched off. Nothing about brand, plan, or payment
 * can change the verified decision. Verified means the org's status is in
 * VERIFIED_NONPROFIT_STATUSES, the client mirror of the server gate in
 * supabase/functions/_shared/donationEligibility.ts.
 */
export function resolveGivingStatus(np: GivingStatusInput): GivingStatus {
  const verified = isVerifiedNonprofitStatus(np.verification_status);
  const claimed = Boolean(np.owner_id);
  const chargesLive = np.charges_enabled === true;
  const donationsAllowed = np.allow_donations !== false;
  const canDonate = verified && chargesLive && donationsAllowed;
  // Switched off by the org is a decision, not a gap: `allow_donations === false`
  // must not be routed around by linking to their site anyway.
  const external = canDonate || !donationsAllowed ? null : safeDonationUrl(np.donation_url);
  const handOffNote = 'Opens their own donation page. The gift goes directly to them.';

  if (verified) {
    return {
      state: 'verified',
      canDonate,
      externalDonationUrl: external,
      pillLabel: 'Verified by Mind Light',
      gateNote: canDonate
        ? '0% platform fee. Your full gift reaches them through their own account.'
        : external
          ? handOffNote
          : 'Verified. Online giving opens once their payout account finishes setup.',
    };
  }
  if (claimed) {
    return {
      state: 'claimed',
      canDonate: false,
      externalDonationUrl: external,
      pillLabel: 'Claimed, verification in progress',
      gateNote: external ? handOffNote : 'Giving opens once Mind Light verifies this organization.',
    };
  }
  return {
    state: 'unverified',
    canDonate: false,
    externalDonationUrl: external,
    pillLabel: 'Unverified listing',
    // Said at the donate control instead of as a paragraph under it. The old
    // sentence explained the policy to someone who had not asked; this one
    // answers the person whose pointer is on the button they cannot press.
    gateNote: external
      ? handOffNote
      : 'This organization is unclaimed. Come back when this organization can actually be donated to.',
  };
}
