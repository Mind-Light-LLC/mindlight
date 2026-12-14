/**
 * @module features/settings/giving/receiptPosture
 *
 * Derives what Settings > Giving may honestly tell an admin about receipts.
 *
 * This replaced two hardcoded "coming soon" rows, and the reason it is a model
 * rather than more copy is that both rows were wrong in OPPOSITE directions.
 * Org-identity sending was described as unbuilt while it has been live for
 * months (`_shared/emailSender.ts` warms the From display-name from the org
 * name on the `donation-confirmation` template). Automated tax receipts were
 * described as merely pending while the thing actually blocking them is that
 * the org has no EIN or postal address on file, which is a fact about THEIR
 * record and something they can fix in an afternoon.
 *
 * Nothing here asserts a delivery outcome. Whether a given donor was emailed
 * is a question about the outbox ledger, not about this record, and a panel
 * that answers it from org fields would be inventing the answer.
 */
import type { GivingOrgInfo } from './givingModel';

/**
 * The only address that may appear in an envelope From, mirrored from
 * `supabase/functions/_shared/emailSender.ts`. The duplication is deliberate:
 * `src/` and the Edge runtime do not share modules (AGENTS.md), so this is a
 * display copy. If the Edge constant ever moves, this string is stale copy on
 * a settings row, never a misdirected email.
 */
export const VERIFIED_SENDER_ADDRESS = 'noreply@mindlight.studio';

/** Reply-To on donor mail today. Per-org Reply-To is not threaded yet. */
export const PLATFORM_REPLY_TO = 'support@mindlight.studio';

/**
 * What the panel may say about automated tax receipts, which is the row this
 * module replaced and the one thing the rewrite left unanswered.
 *
 * Mind Light does not issue them, and that is a decision rather than a missing
 * feature, which is why it is a stated sentence here instead of a "coming soon"
 * row that quietly implies one is on the way. Two reasons, both structural:
 *
 * 1. Under IRC 170(f)(8) the contemporaneous written acknowledgment comes from
 *    the donee organization. The nonprofit is the recipient of record, so it is
 *    the issuer, and a document this platform generated under its own brand
 *    would be asserting an issuer that is not the one the donor gave to.
 * 2. That acknowledgment must state whether goods or services were provided in
 *    exchange for the gift. Nothing in a Stripe charge carries that fact, so any
 *    receipt generated from payment data alone is asserting something nobody
 *    verified.
 *
 * The requirement fields below are collected so an acknowledgment the
 * ORGANIZATION issues can carry them, never so that Mind Light can issue one.
 */
export const TAX_RECEIPT_ISSUANCE_NOTE =
  'Mind Light does not issue or send tax receipts on your behalf. A written acknowledgment has to come from you as the recipient of record, and it has to state whether the donor got anything in exchange, which is a fact only you hold.';

export type ReceiptRequirementKey = 'org-name' | 'ein' | 'mailing-address';

export type ReceiptRequirement = {
  key: ReceiptRequirementKey;
  label: string;
  /** The value on file, or null when the org has not supplied it. */
  value: string | null;
  /** What a donor acknowledgment cannot carry while this is missing. */
  missingConsequence: string;
};

/**
 * Whether the platform is in a position to send anything to a donor at all.
 * Derived from the payout and donations switches this same panel owns, so the
 * admin is never told to go looking somewhere else.
 */
export type ConfirmationState = 'sending' | 'paused' | 'payouts-missing';

export type ReceiptPosture = {
  requirements: ReceiptRequirement[];
  /** The subset of `requirements` with no value on file. */
  missing: ReceiptRequirement[];
  /** True once every field a written acknowledgment must carry is on file. */
  acknowledgmentReady: boolean;
  confirmationState: ConfirmationState;
  /** Display-name donors see on mail sent on this org's behalf. */
  senderName: string;
  senderAddress: string;
  replyTo: string;
  /**
   * True only when the record positively says 501(c)(3). Absence is NOT
   * evidence of ineligibility, so the copy that reads this says the status is
   * unconfirmed rather than that the org is not exempt.
   */
  isConfirmed501c3: boolean;
};

function deriveConfirmationState(info: GivingOrgInfo): ConfirmationState {
  if (!info.payoutsConnected) return 'payouts-missing';
  return info.allowDonations ? 'sending' : 'paused';
}

/** `03` is the 501(c)(3) subsection; the column also carries `3` unpadded. */
function isCharitableSubsection(subsection: string | null): boolean {
  if (!subsection) return false;
  return subsection.trim().replace(/^0+/, '') === '3';
}

export function readReceiptPosture(info: GivingOrgInfo): ReceiptPosture {
  const requirements: ReceiptRequirement[] = [
    {
      key: 'org-name',
      label: 'Organization name',
      value: info.orgName,
      missingConsequence: 'A receipt cannot name who received the gift.',
    },
    {
      key: 'ein',
      label: 'EIN',
      value: info.ein,
      missingConsequence: 'A donor cannot substantiate the gift without your EIN.',
    },
    {
      key: 'mailing-address',
      label: 'Mailing address',
      value: info.mailingAddress,
      missingConsequence: 'A receipt has no address of record for your organization.',
    },
  ];

  const missing = requirements.filter((requirement) => requirement.value === null);

  return {
    requirements,
    missing,
    acknowledgmentReady: missing.length === 0,
    confirmationState: deriveConfirmationState(info),
    senderName: info.orgName ?? 'Mind Light',
    senderAddress: VERIFIED_SENDER_ADDRESS,
    replyTo: PLATFORM_REPLY_TO,
    isConfirmed501c3: isCharitableSubsection(info.irsSubsection),
  };
}

const CONFIRMATION_COPY: Readonly<Record<ConfirmationState, string>> = {
  sending: 'Donors who give through your donation links get a confirmation email automatically.',
  paused: 'Donations are paused, so no confirmation emails are going out.',
  'payouts-missing':
    'Until payouts are connected your links cannot take gifts, so nothing is sent.',
};

/** One sentence describing what donors receive today, given the posture. */
export function describeConfirmationState(state: ConfirmationState): string {
  return CONFIRMATION_COPY[state];
}
