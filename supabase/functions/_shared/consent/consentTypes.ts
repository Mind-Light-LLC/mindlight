/**
 * Consent ledger types (Edge / Deno runtime).
 *
 * The platform sends email and SMS on behalf of nonprofits, and until this
 * module existed it did so with no consent record, no suppression list, no
 * unsubscribe link, and no inbound STOP capture. That is a live CAN-SPAM gap for
 * the organizations already on the platform, before any question of expanding
 * to a jurisdiction with an opt-in regime.
 *
 * THE MESSAGE CLASS IS THE MOST IMPORTANT DISTINCTION HERE. A password reset, a
 * donation confirmation and a team invitation are transactional: they are owed
 * to the recipient, they are not marketing, and blocking them because someone
 * unsubscribed from a newsletter would break the product and help nobody. A
 * newsletter, an appeal and a campaign blast are commercial and carry the full
 * weight of the regime. Getting this line wrong in either direction is a bug:
 * too loose and the platform spams, too tight and a donor never gets a receipt.
 *
 * WHY A LEDGER AND NOT A BOOLEAN. Opt-in regimes require the sender to be able
 * to PRODUCE the consent, not merely assert it. CASL puts the burden of proof on
 * the sender. So consent is an append-only sequence of events with a basis, a
 * source and evidence, and the current state is a projection of that sequence.
 * A single `subscribed` column cannot answer "prove it", which is the only
 * question that matters in an enforcement action.
 *
 * Pure types. No I/O. No `any`.
 */

import type { ConsentRegime } from '../jurisdiction/jurisdictionTypes.ts';

/** Whether a message is owed to the recipient or is marketing to them. */
export type MessageClass =
  /** Owed to the recipient: receipts, password resets, invitations, alerts. */
  | 'transactional'
  /** Marketing or fundraising: newsletters, appeals, campaign sends. */
  | 'commercial';

/** The channel a consent record governs. */
export type ConsentChannel = 'email' | 'sms';

/** Current consent posture for one recipient on one channel for one org. */
export type ConsentState =
  /** A positive, recorded opt-in. Satisfies every regime. */
  | 'express'
  /** Relationship-based consent. Valid only inside a statutory window. */
  | 'implied'
  /** Nothing on record. Permitted under opt-out regimes, fatal under opt-in. */
  | 'unknown'
  /** The recipient asked to stop. Blocks commercial mail permanently. */
  | 'withdrawn';

/** What established an implied consent, which decides which clock applies. */
export type ImpliedConsentBasis =
  /** A donation, purchase or contract. The longer window. */
  | 'transaction'
  /** An enquiry or application. The shorter window. */
  | 'inquiry';

/** How a consent event reached us. Recorded for the evidentiary trail. */
export type ConsentSource =
  | 'donation'
  | 'signup_form'
  | 'event_registration'
  | 'import'
  | 'manual_attestation'
  | 'unsubscribe_link'
  | 'inbound_stop'
  | 'admin_action';

/** One row of the ledger, as the decision engine consumes it. */
export interface ConsentRecord {
  readonly state: ConsentState;
  /** Free text describing how consent was obtained. Required for opt-in proof. */
  readonly basis: string | null;
  /** ISO timestamp of the event that established the current state. */
  readonly establishedAt: string | null;
  /** Which statutory clock applies. Null unless `state` is 'implied'. */
  readonly impliedFrom: ImpliedConsentBasis | null;
  /** ISO timestamp of withdrawal. Null unless `state` is 'withdrawn'. */
  readonly withdrawnAt: string | null;
}

/** The absence of any record. Distinct from a withdrawal on purpose. */
export const NO_CONSENT_RECORD: ConsentRecord = Object.freeze({
  state: 'unknown',
  basis: null,
  establishedAt: null,
  impliedFrom: null,
  withdrawnAt: null,
});

/** Machine-readable outcome codes, for logging and for tests. */
export type ConsentDecisionCode =
  | 'allowed_transactional'
  | 'allowed_express'
  | 'allowed_implied'
  | 'allowed_opt_out_regime'
  | 'denied_withdrawn'
  | 'denied_no_consent'
  | 'denied_implied_expired'
  | 'denied_suppressed';

/** The engine's answer, carrying everything the send path needs to comply. */
export interface ConsentDecision {
  readonly allowed: boolean;
  readonly code: ConsentDecisionCode;
  /** One honest sentence, safe to show a user or hand to Phil. */
  readonly reason: string;
  /** Whether this message must carry an unsubscribe mechanism. */
  readonly requiresUnsubscribeLink: boolean;
  /** Whether this message must carry the organization's postal address. */
  readonly requiresPhysicalAddress: boolean;
  /** Days the organization has to honor a withdrawal under this regime. */
  readonly honorDeadlineDays: number;
  readonly regime: ConsentRegime;
  /** The statute's short name, for user-facing copy. */
  readonly law: string;
}
