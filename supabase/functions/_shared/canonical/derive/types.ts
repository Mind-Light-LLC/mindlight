import type { CanonicalObjectName, FieldType } from '../schema/types.ts';

/**
 * Descriptor derivation: what a program model draft is made of.
 *
 * ── What this is for ─────────────────────────────────────────────────────────
 *
 * A program model descriptor says what ONE organisation's program records look
 * like: the fields they keep on a case, the words they use for the service they
 * deliver, and what they call the people they serve. The spine tables are the
 * same for everybody; the descriptor is the part that differs, and it is data,
 * so a new organisation costs no migration.
 *
 * Somebody has to write that descriptor. Doing it by interview is what makes an
 * Epic or a Salesforce rollout take months. This module writes a DRAFT of it
 * from evidence we already hold: 73 authored connector profiles that record
 * what real nonprofit systems actually export.
 *
 * ── Draft, not descriptor ────────────────────────────────────────────────────
 *
 * Nothing here decides anything. `deriveProgramModel` proposes and a human
 * confirms, exactly like `planIntake` proposes and `runIntake` executes what was
 * approved. That split is the reason the output type is called a draft and
 * carries provenance on every element rather than presenting a flat answer.
 *
 * ── Vendor neutrality ────────────────────────────────────────────────────────
 *
 * Like the rest of `canonical/`, nothing in here names a Mind Light table,
 * `nonprofit_id`, or Supabase. Mapping a confirmed draft into whatever column
 * stores it is the caller's job, and keeping that out means the same function
 * can back a published endpoint.
 */

/**
 * How much a derived element is worth trusting. Ordered weakest last, because
 * `strongestProvenance` relies on the array order below.
 */
export type Provenance =
  /** A profile whose signature matched their file states this outright. */
  | 'authored'
  /** Seen in this organisation's own export, so it is theirs by definition. */
  | 'observed'
  /** The archetype default for this family. Nobody has confirmed it for them. */
  | 'archetype'
  /** A header-overlap guess, because no profile signature matched. */
  | 'inferred';

/** Weakest last. `PROVENANCE_ORDER[0]` is the strongest claim we can make. */
export const PROVENANCE_ORDER: readonly Provenance[] = [
  'authored',
  'observed',
  'archetype',
  'inferred',
];

export function strongestProvenance(candidates: readonly Provenance[]): Provenance {
  for (const rank of PROVENANCE_ORDER) {
    if (candidates.includes(rank)) return rank;
  }
  return 'inferred';
}

/**
 * One derived value plus why we believe it.
 *
 * `evidence` is written for a person reading a review screen, not for a
 * machine: connector keys for `authored`, the organisation's own header text
 * for `observed`, the archetype name for `archetype`. A draft element with an
 * empty `evidence` list is a bug, not a modest claim.
 */
export interface Derived<T> {
  value: T;
  provenance: Provenance;
  evidence: readonly string[];
}

/** One field the descriptor proposes keeping on an enrollment. */
export interface DerivedField {
  /** Descriptor key. The canonical field name where one exists. */
  key: string;
  /** What THIS organisation calls it. Their header wins over our name. */
  label: string;
  type: FieldType;
  provenance: Provenance;
  evidence: readonly string[];
}

/**
 * Confidentiality classes, mirrored from the access model.
 *
 * `sealed` is deliberately absent from everything derivation can propose. A
 * program becomes sealed because a human decided its records are dangerous to
 * expose, and that decision cannot be read off a column layout. See
 * `SEALED_IS_NEVER_DERIVED` in `archetypes.ts`.
 */
export type Confidentiality = 'open' | 'restricted' | 'sealed';

/** The archetypes a family of connectors resolves to. */
export type Archetype = 'direct_service' | 'cohort' | 'episodic';

export interface ProgramModelDraft {
  /** Draft format version, bumped when the shape below changes. */
  version: 1;
  archetype: Derived<Archetype>;
  /** What they call a person they serve: survivor, guest, participant, client. */
  personLabel: Derived<string>;
  /** Canonical objects the evidence says this organisation actually produces. */
  nouns: Derived<readonly CanonicalObjectName[]>;
  /** Fields to keep on an enrollment, canonical ones first. */
  enrollmentFields: readonly DerivedField[];
  /** The vocabulary of things they deliver: shelter night, grocery pickup. */
  serviceTypes: Derived<readonly string[]>;
  confidentiality: Derived<Confidentiality>;
  /**
   * Plain-sentence warnings carried up from the matched profiles' `knownGaps`,
   * plus anything derivation itself could not settle. Shown before confirming.
   */
  gaps: readonly string[];
  /** Connector keys whose profiles produced this draft. */
  matchedConnectors: readonly string[];
  /** Their headers nothing claimed. Candidate custom fields, and the residue. */
  unclaimedHeaders: readonly string[];
}

export interface DeriveInput {
  /** Headers from an export this organisation actually gave us. */
  headers?: readonly string[];
  /** Connector keys they told us they run, when we have no file yet. */
  connectors?: readonly string[];
  /**
   * Distinct values seen per header, when rows were sampled. This is the only
   * source of a real service-type vocabulary; profiles carry the column, never
   * the values inside it.
   */
  sampleValues?: Readonly<Record<string, readonly string[]>>;
}
