/**
 * The consent decision engine (Edge / Deno runtime).
 *
 * One pure function decides whether a message may be sent. Every send path calls
 * it, which is the only way a rule like "CASL forbids this" can be true of the
 * platform rather than true of one code path someone remembered to guard.
 *
 * THE FOUR RULES, in the order they apply and for the reasons they apply in it:
 *
 *   1. SUPPRESSION AND WITHDRAWAL BEAT EVERYTHING COMMERCIAL. A withdrawal is
 *      the one signal that is never overridden by a regime being permissive.
 *
 *   2. TRANSACTIONAL MAIL SURVIVES A WITHDRAWAL. Unsubscribing from a newsletter
 *      must not stop a donation receipt, a password reset or a team invitation.
 *      Both CAN-SPAM and CASL scope their consent requirements to commercial
 *      messages, so this is not a loophole, it is the statute. Getting this
 *      backwards would break the product while helping nobody.
 *
 *   3. OPT-OUT REGIMES PERMIT THE FIRST SEND. Under CAN-SPAM an organization may
 *      email someone it has no relationship with, provided the message carries a
 *      working opt-out and a physical postal address. So `unknown` is allowed
 *      here and the obligations ride along on the decision.
 *
 *   4. OPT-IN REGIMES REQUIRE A POSITIVE RECORD, AND IMPLIED CONSENT EXPIRES.
 *      Under CASL an implied consent from a donation lasts 24 months and from an
 *      enquiry 6 months, then it is gone. An expired implied consent is denied
 *      with a different code from "never had consent", because they are different
 *      conversations to have with the user.
 *
 * WHY `now` IS A PARAMETER. Implied-consent expiry is date arithmetic, and a
 * function that reads the clock internally cannot be tested at a boundary. The
 * caller passes the instant.
 *
 * Pure. No I/O, no DB, no clock. No `any`.
 */

import type { JurisdictionProfile } from '../jurisdiction/jurisdictionTypes.ts';
import {
  NO_CONSENT_RECORD,
  type ConsentDecision,
  type ConsentRecord,
  type MessageClass,
} from './consentTypes.ts';

export interface ConsentEvaluationInput {
  /** The sending organization's jurisdiction profile. */
  readonly profile: JurisdictionProfile;
  /** The recipient's consent record, or NO_CONSENT_RECORD when absent. */
  readonly record?: ConsentRecord;
  readonly messageClass: MessageClass;
  /**
   * True when the recipient is on the org's suppression list. Passed separately
   * from the ledger because the send path checks it on a fast indexed path and
   * must be able to fail closed even if the ledger read failed.
   */
  readonly suppressed?: boolean;
  /** The instant to evaluate expiry against. */
  readonly now: Date;
}

/** Add whole months to a date, clamping day-of-month overflow. */
function addMonths(from: Date, months: number): Date {
  const out = new Date(from.getTime());
  const targetDay = out.getUTCDate();
  out.setUTCMonth(out.getUTCMonth() + months);
  // Clamp: 31 Jan plus 1 month must land on the last day of February, not 2 March.
  if (out.getUTCDate() < targetDay) out.setUTCDate(0);
  return out;
}

/** The statutory window for an implied consent, in months. Null when N/A. */
function impliedWindowMonths(profile: JurisdictionProfile, record: ConsentRecord): number | null {
  if (record.impliedFrom === 'inquiry') return profile.comms.inquiryConsentMonths;
  if (record.impliedFrom === 'transaction') return profile.comms.impliedConsentMonths;
  return null;
}

/** When an implied consent lapses. Null when it does not lapse or cannot be dated. */
export function impliedConsentExpiresAt(
  profile: JurisdictionProfile,
  record: ConsentRecord,
): Date | null {
  if (record.state !== 'implied' || !record.establishedAt) return null;
  const months = impliedWindowMonths(profile, record);
  if (months === null) return null;
  const established = new Date(record.establishedAt);
  if (Number.isNaN(established.getTime())) return null;
  return addMonths(established, months);
}

/**
 * Decide whether this message may be sent.
 *
 * Never throws. An unparseable date or a missing record resolves to the
 * conservative branch for the regime rather than an exception, because an
 * exception in a send loop is an outage and a denial is a deferred send.
 */
export function evaluateConsent(input: ConsentEvaluationInput): ConsentDecision {
  const { profile, messageClass, now } = input;
  const record = input.record ?? NO_CONSENT_RECORD;
  const suppressed = input.suppressed === true;
  const comms = profile.comms;

  const base = {
    requiresPhysicalAddress: comms.requiresPhysicalAddress,
    honorDeadlineDays: comms.unsubscribeHonorDays,
    regime: comms.regime,
    law: comms.law,
  } as const;

  // Rule 2 first in code, because it is the widest exemption and checking it
  // before suppression is what keeps a receipt deliverable to someone who
  // unsubscribed from the newsletter. Transactional mail carries no unsubscribe
  // requirement, but still carries sender identification obligations upstream.
  if (messageClass === 'transactional') {
    return {
      ...base,
      allowed: true,
      code: 'allowed_transactional',
      reason:
        'Transactional message. It is owed to the recipient, so it is not gated on marketing consent.',
      requiresUnsubscribeLink: false,
    };
  }

  // Rule 1. Suppression and withdrawal are terminal for commercial mail.
  if (suppressed || record.state === 'withdrawn') {
    return {
      ...base,
      allowed: false,
      code: suppressed ? 'denied_suppressed' : 'denied_withdrawn',
      reason: suppressed
        ? 'This recipient is on the suppression list for this organization, so no commercial message may be sent.'
        : 'This recipient withdrew consent, so no commercial message may be sent. A withdrawal does not expire.',
      requiresUnsubscribeLink: true,
    };
  }

  if (record.state === 'express') {
    return {
      ...base,
      allowed: true,
      code: 'allowed_express',
      reason: 'Express consent is on record for this recipient.',
      requiresUnsubscribeLink: true,
    };
  }

  // Rule 3. Opt-out regimes permit a first contact with obligations attached.
  if (comms.model === 'opt_out') {
    return {
      ...base,
      allowed: true,
      code: 'allowed_opt_out_regime',
      reason: `${comms.law} permits this send without prior consent, provided the message carries a working unsubscribe and the organization's physical postal address.`,
      requiresUnsubscribeLink: true,
    };
  }

  // Rule 4. Opt-in regimes: implied consent is real but perishable.
  if (record.state === 'implied') {
    const expiresAt = impliedConsentExpiresAt(profile, record);
    if (expiresAt === null) {
      return {
        ...base,
        allowed: false,
        code: 'denied_no_consent',
        reason: `${comms.law} requires consent that can be produced on request. This record claims implied consent but carries no dated basis, so it cannot be relied on.`,
        requiresUnsubscribeLink: true,
      };
    }
    if (now.getTime() <= expiresAt.getTime()) {
      return {
        ...base,
        allowed: true,
        code: 'allowed_implied',
        reason: `Implied consent under ${comms.law} is valid until ${expiresAt.toISOString().slice(0, 10)}.`,
        requiresUnsubscribeLink: true,
      };
    }
    return {
      ...base,
      allowed: false,
      code: 'denied_implied_expired',
      reason: `Implied consent under ${comms.law} lapsed on ${expiresAt.toISOString().slice(0, 10)}. Express consent is needed before sending again.`,
      requiresUnsubscribeLink: true,
    };
  }

  return {
    ...base,
    allowed: false,
    code: 'denied_no_consent',
    reason: `${comms.law} is an opt-in regime and there is no consent on record for this recipient, so this message may not be sent.`,
    requiresUnsubscribeLink: true,
  };
}

/**
 * Partition a recipient list into sendable and blocked, preserving the reason
 * for each block. The bulk-send path needs the blocked list to explain itself,
 * not just a filtered array, because "we skipped 40 of your 200 contacts" is
 * only actionable with the reasons attached.
 */
export function partitionRecipients<T>(
  recipients: readonly T[],
  evaluate: (recipient: T) => ConsentDecision,
): { sendable: T[]; blocked: Array<{ recipient: T; decision: ConsentDecision }> } {
  const sendable: T[] = [];
  const blocked: Array<{ recipient: T; decision: ConsentDecision }> = [];
  for (const recipient of recipients) {
    const decision = evaluate(recipient);
    if (decision.allowed) sendable.push(recipient);
    else blocked.push({ recipient, decision });
  }
  return { sendable, blocked };
}
