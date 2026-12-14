/**
 * @module features/settings/giving/connectStatusModel
 *
 * Turns the org record plus the live `connect-account-status` read into the one
 * state Settings > Giving shows, and into plain-language lines for what Stripe
 * still needs. Pure.
 *
 * The bar mirrors the server gate in `_shared/donationEligibility.ts`: a gift
 * goes through only when Stripe can take charges (card payments AND transfers)
 * AND the org is verified AND the donations switch is on. This panel must never
 * say "Donations are on" while any of those would refuse the checkout.
 */
import { isVerifiedNonprofitStatus } from '@config/verifiedStatuses';

/** The `connect-account-status` response (stripe-api). */
export type ConnectStatusResult = {
  connected: boolean;
  chargesEnabled?: boolean;
  detailsSubmitted?: boolean;
  payoutsEnabled?: boolean;
  transfersActive?: boolean;
  requirements?: {
    currentlyDue?: string[];
    pastDue?: string[];
    pendingVerification?: string[];
    disabledReason?: string | null;
    currentDeadline?: string | null;
  };
};

export type GivingReadinessInput = {
  stripeAccountId: string | null;
  /** Last-known `nonprofits.charges_enabled`, used until the live read answers. */
  chargesEnabled: boolean;
  verificationStatus: string | null;
  allowDonations: boolean;
  live: ConnectStatusResult | null;
};

export type GivingReadiness =
  | { kind: 'not_connected' }
  | {
      kind: 'needs_info';
      due: string[];
      pastDue: string[];
      deadline: string | null;
      disabledReason: string | null;
    }
  | { kind: 'under_review' }
  | { kind: 'needs_verification'; switchOn: boolean }
  | { kind: 'ready'; donationsOn: boolean };

function unique(list: string[]): string[] {
  return Array.from(new Set(list));
}

/** Plain-language label for one Stripe requirement code. */
export function describeRequirement(code: string): string {
  const c = code.toLowerCase();
  if (c.startsWith('external_account')) return 'A bank account for payouts';
  if (c.startsWith('tos_acceptance')) return "Accept Stripe's terms of service";
  if (c.includes('verification.document') && c.startsWith('company')) {
    return 'A document that verifies the organization';
  }
  if (c.includes('verification.document')) return 'A photo ID for the organization representative';
  if (c.startsWith('company.tax_id')) return "The organization's EIN";
  if (c.startsWith('company.address')) return "The organization's address";
  if (c.startsWith('company.phone')) return "The organization's phone number";
  if (c.startsWith('company.name')) return "The organization's legal name";
  if (c.startsWith('company.')) return 'Details about the organization';
  if (c.startsWith('business_profile.url')) return "The organization's website";
  if (c.startsWith('business_profile.mcc')) return 'The type of organization';
  if (c.startsWith('business_profile')) return 'A description of the organization';
  if (c.startsWith('representative') || c.startsWith('person_') || c.startsWith('individual')) {
    return 'Details about the organization representative';
  }
  if (c.startsWith('owners') || c.startsWith('directors') || c.startsWith('executives')) {
    return 'Details about the organization leadership';
  }
  return code.replace(/[._]/g, ' ');
}

/** Plain-language reason for a Stripe `disabled_reason`, or null. */
export function describeDisabledReason(reason: string | null | undefined): string | null {
  if (!reason) return null;
  if (reason.startsWith('requirements.past_due')) {
    return 'Stripe paused this account because required details are past due.';
  }
  if (reason.startsWith('requirements.pending_verification')) {
    return 'Stripe is checking the details you sent.';
  }
  if (reason.startsWith('rejected')) {
    return 'Stripe declined this account. Contact Stripe support to resolve it.';
  }
  if (reason === 'under_review') return 'Stripe is reviewing this account.';
  return 'Stripe has paused charges on this account.';
}

export function deriveGivingReadiness(input: GivingReadinessInput): GivingReadiness {
  if (!input.stripeAccountId && input.live?.connected !== true) return { kind: 'not_connected' };
  if (input.live && input.live.connected !== true) return { kind: 'not_connected' };

  const chargesEnabled = input.live ? input.live.chargesEnabled === true : input.chargesEnabled;
  if (!chargesEnabled) {
    const req = input.live?.requirements ?? {};
    const due = unique(
      [...(req.pastDue ?? []), ...(req.currentlyDue ?? [])].map(describeRequirement),
    );
    const pastDue = unique((req.pastDue ?? []).map(describeRequirement));
    if (input.live && due.length === 0 && (req.pendingVerification ?? []).length > 0) {
      return { kind: 'under_review' };
    }
    return {
      kind: 'needs_info',
      due,
      pastDue,
      deadline: req.currentDeadline ?? null,
      disabledReason: describeDisabledReason(req.disabledReason),
    };
  }

  if (!isVerifiedNonprofitStatus(input.verificationStatus)) {
    return { kind: 'needs_verification', switchOn: input.allowDonations };
  }
  return { kind: 'ready', donationsOn: input.allowDonations };
}
