/**
 * The delivery half of the canonical model: the people an organization serves
 * and what it actually delivered to them.
 *
 * ── Why this exists ──────────────────────────────────────────────────────────
 *
 * Every one of the six original canonical objects is fundraising-shaped:
 * constituent, gift, recurring series, fundraising dimension, note, tag. That is
 * the correct shape for a donor CRM and it is the wrong shape for a third of the
 * connector catalog. Apricot, CaseWorthy, Clarity HMIS, ETO, Penelope,
 * Link2Feed, Primarius, PantrySoft, VolunteerHub and the rest are systems of
 * record for the work itself, and their core objects are the person served, the
 * episode of service, the thing delivered, the shift worked and the outcome
 * measured. We had a canonical target for none of them, so those thirty-three
 * rows could not be mapped at all.
 *
 * ── Where the shapes come from ───────────────────────────────────────────────
 *
 * Four of the five are derived from HUD's "HMIS CSV Format Specifications",
 * Version 1.0, October 2025 (FY2026), already read by
 * `_shared/connectors/hmis/`. That is not an arbitrary choice of source. It is
 * the only MANDATED schema in the sector: every HMIS in the United States must
 * emit it, so a shape derived from it is one that hundreds of agencies can
 * already produce without being asked to do anything new.
 *
 *   client            <- Client.csv
 *   service_episode   <- Enrollment.csv + Exit.csv
 *   service_delivery  <- Services.csv
 *   outcome_measure   <- Assessment.csv, AssessmentResults.csv, IncomeBenefits.csv
 *
 * `volunteer_shift` is NOT from HMIS, and the plan that scoped this work was
 * wrong to say all five were. HMIS is a client-side standard and has no volunteer
 * concept at all. That shape is derived instead from what the volunteer platforms
 * actually model in common (VolunteerHub, Galaxy Digital, Better Impact, POINT:
 * opportunity, shift, signup, hours) and from the `volunteer_opportunities`,
 * `volunteer_signups` and `volunteer_hours` tables this repo already has.
 *
 * ── What is deliberately NOT modelled ────────────────────────────────────────
 *
 * HMIS `Client.csv` carries a detailed race, ethnicity and gender block, plus
 * SSN and date of birth. None of it is a field here. Modelling a field is an
 * invitation to populate it, and we have no surface that needs a served person's
 * race. What arrives still reaches `source_record`, where the custody model
 * governs it and where a future need can read it deliberately, rather than
 * sitting in a typed column because a mapper filled one in.
 *
 * The identity fields that ARE here are optional and, by default, absent: the
 * export envelope refuses an unhashed client-level export unless someone passes
 * `allowUnhashed`, so the normal case is that `identity` is a hash and the name
 * fields are undefined. `identity_hashed` records which case produced the row,
 * because a consumer must not have to guess whether a string is a name.
 */

/** How the identity fields on a client row were produced. See the envelope. */
export type ClientIdentityHashing = 'unhashed' | 'sha1_rhy' | 'hashed_other' | 'unknown';

/**
 * A person the organization serves.
 *
 * NOT a `CanonicalConstituent`. A constituent is someone who gives; a client is
 * someone served, they are governed by different rules, and the same human can
 * be both without the two records being merged. Deciding when they ARE the same
 * human is a separate, red-tier problem and this shape deliberately does not
 * pretend to have solved it: there is no cross-system identity key here.
 */
export interface CanonicalClient {
  external_id: string;
  /** Which hashing the source applied. Decides whether the names below are real. */
  identity_hashed: ClientIdentityHashing;
  /** Present only for an export the org deliberately allowed to arrive unhashed. */
  first_name?: string;
  last_name?: string;
  /** HMIS NameDataQuality / DOBDataQuality, kept because it changes what a count means. */
  name_quality?: string;
  dob_quality?: string;
  veteran_status?: string;
  /** The source's own project or agency id, when the export scopes clients by one. */
  source_org_external_id?: string;
  source_updated_at?: string;
  /** Set when the source marked the row deleted. See SOFT_DELETE_COLUMN. */
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}

/**
 * One period of enrolled service: a client in a project, from entry to exit.
 *
 * Entry and exit are one object rather than two because an open episode and a
 * closed one differ only by `exit_date`, and splitting them produces two rows
 * that have to be kept in agreement by every consumer.
 */
export interface CanonicalServiceEpisode {
  external_id: string;
  client_external_id: string;
  /** The project, program or site the client is enrolled in. */
  program_external_id?: string;
  entry_date: string;
  exit_date?: string;
  /** HMIS Exit.Destination. The single most reported outcome in the sector. */
  exit_destination?: string;
  /** Household grouping, so a family is not counted as four unrelated episodes. */
  household_external_id?: string;
  relationship_to_head_of_household?: string;
  disabling_condition?: string;
  source_updated_at?: string;
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}

/**
 * One discrete thing delivered: a night of shelter, a food box, a bus pass, a
 * rent payment.
 *
 * `quantity` and `unit` are what make this shape work for a food bank as well as
 * a shelter. "Pounds distributed" is this object with `unit: 'lb'`, and a food
 * bank's central number stops needing its own bespoke pipeline.
 */
export interface CanonicalServiceDelivery {
  external_id: string;
  client_external_id?: string;
  episode_external_id?: string;
  program_external_id?: string;
  delivered_on: string;
  /** The source's own category, verbatim. HMIS RecordType / TypeProvided. */
  service_type?: string;
  service_subtype?: string;
  quantity?: number;
  /** Free text on purpose: 'lb', 'night', 'meal', 'ride', 'visit'. */
  unit?: string;
  /** Financial assistance paid on the client's behalf, distinct from quantity. */
  assistance_amount?: number;
  currency?: string;
  source_updated_at?: string;
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}

/**
 * One measured value about a client at a point in time.
 *
 * Deliberately key/value rather than a column per measure. The sector's
 * assessments are not a fixed set: HMIS ships income, benefits, disabilities and
 * health, each CoC adds its own, and a case management system lets an agency
 * define more. A typed column per measure would be obsolete on arrival, so the
 * measure is named by `measure_key` and the shape stays stable.
 */
export interface CanonicalOutcomeMeasure {
  external_id: string;
  client_external_id: string;
  episode_external_id?: string;
  measured_at: string;
  /** HMIS DataCollectionStage: entry, update, annual, exit, post_exit. */
  collection_stage?: string;
  /** What was measured, in the source's own vocabulary. */
  measure_key: string;
  value_text?: string;
  value_number?: number;
  value_unit?: string;
  source_updated_at?: string;
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}

/**
 * One volunteer's shift: scheduled, worked, or both.
 *
 * `hours_logged` is separate from the start and end times on purpose. Every
 * volunteer platform in the catalog distinguishes what was scheduled from what
 * was actually served, and the hours figure is the one that reaches a board
 * report and an in-kind valuation. Deriving it from the timestamps would quietly
 * turn a no-show into a full shift.
 */
export interface CanonicalVolunteerShift {
  external_id: string;
  volunteer_external_id: string;
  opportunity_external_id?: string;
  program_external_id?: string;
  starts_at?: string;
  ends_at?: string;
  /** What the volunteer actually served. Not derived from the times above. */
  hours_logged?: number;
  /** The source's own state: registered, confirmed, attended, no_show, cancelled. */
  status?: string;
  role?: string;
  location?: string;
  source_updated_at?: string;
  deleted_at?: string;
  source_record?: Record<string, unknown>;
}
