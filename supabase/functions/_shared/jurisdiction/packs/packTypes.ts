/**
 * Jurisdiction pack record types (Edge / Deno runtime).
 *
 * The country registry next door (`../jurisdictionTypes.ts`) says what a
 * country IS: its identifier, its annual return, its consent statute. A pack
 * says what an organization there must DO before a governed verb may run, and
 * it says it as data the evaluator reads, never as prompt text a model recalls.
 *
 * NESTED. Codes are ISO 3166-1 plus 3166-2 (`US`, `US-CA`, `US-FL`; later `CA`,
 * `CA-QC`, `GB`, `GB-SCT`). A subdivision pack overlays its parent: it may add a
 * clause, replace one by id, bind a verb the parent does not, or disable one the
 * parent does. Law is cumulative, so every pack in the chain has to have
 * researched a dimension before the evaluator will speak to it.
 *
 * TWO CLOCKS, the reason this file exists. Rules change, and a citation has to
 * say when and why. Every clause version carries EFFECTIVE time (when the rule
 * was in force in the world: `effectiveFrom`, `effectiveTo`) and VERIFICATION
 * time (when we last checked it and against what: `verifiedAt`, `verifiedBy`,
 * `source`, `reviewBy`). A clause is never edited in place. A change is a new
 * version that closes the prior one and names the instrument that changed it.
 * `changeKind: 'correction'` is the honest case where the law did not move and
 * our knowledge did; it is the distinction a director will ask about.
 *
 * This mirrors `org_assertions` (`valid_from`, `valid_to`, `superseded_by`,
 * observation time) on purpose: facts and rules are the same shape in time.
 *
 * ABSENCE IS ABSTAIN. A dimension is `unresearched` until a person has checked
 * it, and an unresearched dimension anywhere in the chain makes the evaluator
 * abstain. It never permits by silence. Pure types and constants. No `any`.
 */

import type { Authority } from '../../../../../packages/compliance/src/types.ts';

/** Re-exported so consumers have exactly one definition of a cited authority. */
export type { Authority };

/** ISO 3166-1 alpha-2, optionally with a 3166-2 subdivision: `US`, `US-CA`. */
export type PackCode = string;

/** `YYYY-MM-DD`. Compares correctly as a string, which the evaluator relies on. */
export type IsoDate = string;

/** The dimensions a pack has to say something about, or admit it has not. */
export type PackDimension =
  | 'identity'
  | 'entityTypes'
  | 'filing'
  | 'receipting'
  | 'solicitation'
  | 'comms'
  | 'fundraisingRestrictions'
  | 'money'
  | 'taxonomy'
  | 'connectors'
  | 'residency';

export const PACK_DIMENSIONS: readonly PackDimension[] = Object.freeze([
  'identity',
  'entityTypes',
  'filing',
  'receipting',
  'solicitation',
  'comms',
  'fundraisingRestrictions',
  'money',
  'taxonomy',
  'connectors',
  'residency',
]);

/**
 * The universal verbs a pack can bind. A verb is the same everywhere; what it
 * requires, and whether it exists at all, is what the pack says. The UK has no
 * donor tax receipt and a Gift Aid declaration instead, which is why both verbs
 * are here and a pack may disable one and bind the other.
 */
export type GovernedVerb =
  | 'issue_donation_acknowledgment'
  | 'send_solicitation'
  | 'publish_public_field'
  | 'run_raffle'
  | 'file_annual_return'
  | 'record_gift_aid_declaration';

/**
 * Which date governs a verb. The rule in force on THAT date decides, not the
 * date somebody pressed the button: a receipt follows the contribution date, a
 * return follows the fiscal year end, a solicitation follows the send.
 */
export type AsOfBasis = 'action_date' | 'contribution_date' | 'fiscal_year_end';

export const VERB_AS_OF_BASIS: Readonly<Record<GovernedVerb, AsOfBasis>> = Object.freeze({
  issue_donation_acknowledgment: 'contribution_date',
  send_solicitation: 'action_date',
  publish_public_field: 'action_date',
  run_raffle: 'action_date',
  file_annual_return: 'fiscal_year_end',
  record_gift_aid_declaration: 'contribution_date',
});

/** The dimension whose research a verb depends on. */
export const VERB_DIMENSION: Readonly<Record<GovernedVerb, PackDimension>> = Object.freeze({
  issue_donation_acknowledgment: 'receipting',
  send_solicitation: 'solicitation',
  publish_public_field: 'solicitation',
  run_raffle: 'fundraisingRestrictions',
  file_annual_return: 'filing',
  record_gift_aid_declaration: 'receipting',
});

export const GOVERNED_VERBS: readonly GovernedVerb[] = Object.freeze(
  Object.keys(VERB_AS_OF_BASIS) as GovernedVerb[],
);

/** What we read when we verified a clause, kept so drift can be detected later. */
export interface ClauseSource {
  /** Null only when no stable public page states the rule; say so in quotedText. */
  readonly url: string | null;
  /** sha256 of the retrieved section, or null when the page is not hashable. */
  readonly contentHash: string | null;
  readonly retrievedAt: IsoDate;
  /** The words we rely on, verbatim. Never a paraphrase. */
  readonly quotedText: string;
}

/**
 * Why a clause has a new version. `correction` means we were wrong and the
 * world did not change; every other kind names a change in the world.
 */
export type ChangeKind = 'amended' | 'repealed' | 'indexed' | 'reinterpreted' | 'correction';

/** A value that holds only for a window of time. Thresholds are never bare numbers. */
export interface DatedValue<T> {
  readonly value: T;
  readonly effectiveFrom: IsoDate;
  readonly effectiveTo: IsoDate | null;
  readonly authority: Authority;
}

/**
 * What a clause does to the verb. Composition is by strictness:
 * refuse > abstain > require > permit.
 */
export type ClauseEffect = 'permit' | 'require' | 'refuse' | 'abstain';

/** Something the action payload must carry for a `require` clause to pass. */
export type Requirement =
  | { readonly kind: 'disclosure_text'; readonly text: string }
  | { readonly kind: 'registration_on_file'; readonly authority: string }
  | { readonly kind: 'content_field'; readonly field: string };

/** When a clause applies. Data over the payload, never code. */
export type Predicate =
  | { readonly kind: 'always' }
  | {
      readonly kind: 'amount_at_least';
      readonly field: string;
      readonly threshold: readonly DatedValue<number>[];
    }
  | { readonly kind: 'entity_type_in'; readonly types: readonly string[] }
  | { readonly kind: 'tax_status_in'; readonly statuses: readonly string[] }
  | { readonly kind: 'legal_form_in'; readonly forms: readonly string[] };

/** Alias for clause trigger predicates. */
export type WhenClause = Predicate;

/** Entity and tax posture fields an evaluation payload may carry. */
export interface EvaluationInput {
  readonly entityType?: string | null;
  readonly taxStatuses?: readonly string[];
  readonly legalForm?: string | null;
  readonly [key: string]: unknown;
}

/** One version of one clause. Versions of a clause never overlap in effective time. */
export interface ClauseVersion {
  /** Stable across versions. `<dimension>.<snake_case>`, e.g. `receipting.written_acknowledgment`. */
  readonly clauseId: string;
  /** 1, 2, 3 within the clauseId. */
  readonly version: number;
  /** A draft is invisible to the evaluator and to citations until a person confirms it. */
  readonly status: 'published' | 'draft';
  readonly dimension: PackDimension;
  readonly verb: GovernedVerb;
  readonly when: Predicate;
  readonly effect: ClauseEffect;
  readonly requires: readonly Requirement[];
  readonly authority: Authority;
  readonly effectiveFrom: IsoDate;
  readonly effectiveTo: IsoDate | null;
  readonly verifiedAt: IsoDate;
  /** A person. A model may appear in `draftedBy`, never here. */
  readonly verifiedBy: string;
  readonly draftedBy: string | null;
  readonly source: ClauseSource;
  readonly reviewBy: IsoDate;
  /** The prior version number this one replaces, or null for the first. */
  readonly supersedes: number | null;
  /** The amending instrument, or the reason we were wrong. Required with `supersedes`. */
  readonly changeReason: string | null;
  readonly changeKind: ChangeKind | null;
}

/** What a pack knows about one dimension. `covered` is a claim and carries its proof. */
export type Coverage<T> =
  | {
      readonly status: 'covered';
      readonly value: T;
      readonly authority: readonly Authority[];
      readonly verifiedAt: IsoDate;
      readonly verifiedBy: string;
      readonly reviewBy: IsoDate;
    }
  | { readonly status: 'unresearched' }
  | {
      readonly status: 'not_applicable';
      readonly authority: readonly Authority[];
      readonly verifiedAt: IsoDate;
      readonly verifiedBy: string;
    };

export interface PackChangelogEntry {
  readonly version: string;
  readonly date: IsoDate;
  readonly clauseIds: readonly string[];
  readonly reason: string;
}

/** A verb this pack turns off, with the authority that says it does not exist here. */
export interface DisabledVerb {
  readonly verb: GovernedVerb;
  readonly reason: string;
  readonly authority: Authority;
}

/** One jurisdiction's pack. Data, versioned, never mutated at runtime. */
export interface JurisdictionPack {
  readonly code: PackCode;
  readonly parent: PackCode | null;
  readonly name: string;
  /** Semver of the pack data. Bumped by every clause change. */
  readonly version: string;
  readonly changelog: readonly PackChangelogEntry[];
  /** Data packs narrow `unknown` per dimension. The evaluator reads only `status`. */
  readonly dimensions: Readonly<Record<PackDimension, Coverage<unknown>>>;
  readonly clauses: readonly ClauseVersion[];
  readonly disabledVerbs: readonly DisabledVerb[];
  /**
   * Regex source matched against the org row's normalised `state` to name a
   * nested pack (two uppercase letters for a US state). Null when the country
   * has no nested packs. Data on the country pack, so a new country never
   * needs code.
   */
  readonly subdivisionPattern: string | null;
}

export type GapReason = 'unresearched' | 'no_version_effective_at' | 'no_clause' | 'missing_input';

export interface PolicyGap {
  readonly pack: PackCode | null;
  readonly dimension: PackDimension;
  readonly reason: GapReason;
  /** The clause or payload field the gap is about, when there is one. */
  readonly detail: string | null;
}

export interface UsedClause {
  readonly clauseId: string;
  readonly version: number;
  readonly pack: PackCode;
  readonly effect: ClauseEffect;
}

/**
 * The record of one evaluation. Everything needed to reconstruct it later is
 * here, which is what lets a past decision be replayed against a newer pack
 * and the difference attributed to a rule change rather than a memory.
 */
export interface PolicyDecision {
  readonly decision: ClauseEffect;
  readonly verb: GovernedVerb;
  readonly asOf: IsoDate;
  readonly asOfBasis: AsOfBasis;
  /** The most specific code in the chain, or null when the chain was empty. */
  readonly jurisdiction: PackCode | null;
  readonly chain: readonly { readonly code: PackCode; readonly version: string }[];
  readonly clauses: readonly UsedClause[];
  readonly requirementsMet: readonly Requirement[];
  readonly requirementsUnmet: readonly Requirement[];
  readonly gaps: readonly PolicyGap[];
  /** The pack that disabled the verb, when the decision is a refusal for that reason. */
  readonly disabledBy: PackCode | null;
  readonly oldestVerifiedAt: IsoDate | null;
  /** True when any used clause is past its reviewBy. Does not change the decision. */
  readonly stale: boolean;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a well-formed `YYYY-MM-DD` that parses to that same calendar date. */
export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
