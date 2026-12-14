/**
 * The grants half of the canonical model: what an organization asked a funder
 * for, and what it owes the funder afterwards.
 *
 * Separate from `canonicalDelivery.ts` on purpose. Both were missing for the
 * same reason, that the original six canonical objects are all donor-shaped, but
 * they are not the same concern: delivery describes the work done for people
 * served, and this describes a money-in workflow with a counterparty, a
 * deadline, and obligations that outlive the payment.
 *
 * ── Where the shapes come from ───────────────────────────────────────────────
 *
 * The common ground across the grants systems in the catalog (Foundant,
 * Submittable, Fluxx, Instrumentl) plus what this repo already models in
 * `grant_opportunities`, `grant_application_sections`,
 * `grant_application_milestones` and `grant_extracted_requirements`.
 *
 * Every one of those platforms distinguishes the same four things: the funder's
 * opportunity, the organization's application to it, the decision, and the
 * reporting owed after an award. The decision is folded into the application
 * here rather than given its own object, because a decision without its
 * application is not a record anyone can act on, and splitting them produces two
 * rows every consumer has to keep in agreement.
 *
 * ── The one that is easy to get wrong ────────────────────────────────────────
 *
 * `amount_requested` and `amount_awarded` are separate nullable fields rather
 * than one `amount` that changes meaning after a decision. A partially funded
 * grant is the normal case, not the exception, and an organization's pipeline
 * number and its actual revenue are different questions. Collapsing them makes
 * the difference unrecoverable the moment the award lands.
 */

/**
 * One application to one funding opportunity, including its outcome.
 *
 * `status` is the source's own string rather than an enum. Foundant, Submittable
 * and Fluxx each ship a different and configurable set, an administrator can add
 * more, and mapping them onto a fixed list would either lose states or invent a
 * translation nobody checked. What the funder calls it is what gets stored.
 */
export interface CanonicalGrantApplication {
  external_id: string;
  /** The funder, as the source names them. */
  funder_name?: string;
  /** The funder's own opportunity or program, when the source carries one. */
  opportunity_external_id?: string;
  opportunity_title?: string;
  /** Our program the money is intended for, when the source records it. */
  program_external_id?: string;
  status?: string;
  /** What was asked for. Survives the decision, see the header. */
  amount_requested?: number;
  /** What was granted. Absent while pending, and not equal to requested. */
  amount_awarded?: number;
  currency?: string;
  submitted_at?: string;
  /** When the funder decided, whichever way it went. */
  decided_at?: string;
  deadline?: string;
  /** The period the money covers, which is rarely the decision date. */
  period_start?: string;
  period_end?: string;
  source_updated_at?: string;
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}

/**
 * One reporting obligation attached to an award.
 *
 * Modelled because it is the half of grants management that actually causes
 * harm when it is missed. A late report is how an organization loses a renewal,
 * and it is invisible in every donor CRM: the money already landed, so nothing
 * in the fundraising model has any reason to still be tracking it.
 */
export interface CanonicalGrantReport {
  external_id: string;
  application_external_id: string;
  /** The source's own label: interim, final, financial, narrative. */
  report_type?: string;
  due_date?: string;
  submitted_at?: string;
  status?: string;
  /** The period the report covers, which is not the period it is due in. */
  period_start?: string;
  period_end?: string;
  source_updated_at?: string;
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}
