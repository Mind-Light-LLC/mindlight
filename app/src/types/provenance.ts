/**
 * Provenance contract — src (Vite) runtime mirror.
 *
 * Entity-agnostic generalization of the Mission Ledger per-field provenance
 * shape so any transactional entity (programs, grants, financial transactions,
 * later) can carry the same `{ source, source_ref, source_confidence,
 * ingested_at, evidence }` four-tuple-plus-evidence, plus an explicit L0 to L4
 * verification ladder.
 *
 * DUPLICATION IS INTENTIONAL. This module is the byte-for-shape mirror of the
 * Edge (Deno) module at `supabase/functions/_shared/provenance/`. There is NO
 * cross-runtime import (`src/` <-> `supabase/functions/`) per
 * `.claude/rules/supabase.md` ("Edge-mirror types are duplicated on purpose").
 * When you change a shape here, mirror it in the Edge module; the two test
 * suites assert the same fixtures so a divergence fails one runtime.
 *
 * Kept as a single auditable file (types + helpers) so the mirror is easy to
 * diff against the Edge copy. If it crosses the 400-line modularity hard cap,
 * split helpers into `src/types/provenanceLadder.ts` and re-export here.
 *
 * No schema migration in this slug. Field names are preserved from the live
 * `mission_ledger` JSONB column so a later migration can read existing
 * `source_attribution` rows without a rename.
 */

// ─── Types ────────────────────────────────────────────────────────────────

/**
 * Discriminator for which source produced a claim.
 *
 * The first set mirrors the Mission Ledger source kinds (`self_attested` is the
 * generalized name for `admin_entry` / `admin_edit` / `manual`). The last three
 * are new to support the upper rungs of the ladder that had no existing token:
 *   - `cross_source`: corroborated across >= 2 independent sources (L2).
 *   - `independent_eval`: external evaluator (L4).
 *   - `controlled_capture`: signed / geotagged / timestamped media (L3, Wave 4).
 *
 * New values also need an allowance in
 * `docs/product/LEDGER_BOOTSTRAP_SOURCES.md` (consent policy) when that doc
 * exists; see build.md follow-up.
 */
export type SourceKind =
  | 'self_attested'
  | 'irs_990'
  | 'irs_bmf'
  | 'candid'
  | 'website_crawl'
  | 'phil_suggestion'
  | 'cross_source'
  | 'independent_eval'
  | 'controlled_capture';

/** Categorical confidence; preserved from the existing JSONB column. */
export type SourceConfidence = 'low' | 'medium' | 'high';

/**
 * Verification ladder (lifted from
 * `docs/engineering/VERIFIED_RECORD_BUILD_PLAN.md`):
 *   L0 self-attested (no evidence)
 *   L1 document-backed (verbatim source span)
 *   L2 cross-source corroborated (e.g. Stripe txn matched to a program link)
 *   L3 third-party (IRS 990, Candid, controlled-capture media)
 *   L4 independent evaluation
 *
 * Ordinal, low to high. L0 is the floor and the fail-safe.
 */
export type VerificationLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

/**
 * Per-field provenance record. Generalization of the live four-tuple plus
 * evidence; field names match the `mission_ledger` JSONB shape exactly.
 */
export interface SourceAttribution {
  /** Where this claim came from. */
  source: SourceKind;
  /** Stable per-source citation (URL, filing year + id, Candid record id, query hash). */
  source_ref: string;
  /** Categorical confidence; preserved from the existing JSONB shape. */
  source_confidence: SourceConfidence;
  /** UTC ISO 8601 of ingestion / capture. */
  ingested_at: string;
  /** Short verbatim span backing the claim; null when self-attested. */
  evidence: string | null;
  /**
   * Derived ladder level. Optional on input (helpers derive it) and on legacy
   * JSONB rows written before this contract; required on a fully built record.
   */
  verification_level?: VerificationLevel;
}

/**
 * Per-field provenance, keyed by entity column name. Mirrors the JSONB column
 * shape. An empty map (`{}`) is valid and mirrors the migration default
 * (`'{}'::jsonb`): an entity with no sourced fields yet.
 */
export type SourceAttributionMap = Record<string, SourceAttribution>;

// ─── Ladder ─────────────────────────────────────────────────────────────────

/** Ordinal rank of each ladder level, low to high. Internal to comparisons. */
const LEVEL_RANK: Record<VerificationLevel, number> = {
  L0: 0,
  L1: 1,
  L2: 2,
  L3: 3,
  L4: 4,
};

/**
 * Source floor: the HIGHEST level a given source can reach. Evidence presence
 * and confidence can only hold a claim at or below this floor, never above it.
 *
 *   - `self_attested`                              -> L0 (a self-claim cannot exceed L0)
 *   - `website_crawl`, `phil_suggestion`           -> L1 (document-backed, if a span exists)
 *   - `cross_source`                               -> L2 (corroborated across >= 2 sources)
 *   - `irs_990`, `irs_bmf`, `candid`,
 *     `controlled_capture`                         -> L3 (third-party / official record)
 *   - `independent_eval`                           -> L4 (external evaluation)
 */
const SOURCE_FLOOR: Record<SourceKind, VerificationLevel> = {
  self_attested: 'L0',
  website_crawl: 'L1',
  phil_suggestion: 'L1',
  cross_source: 'L2',
  irs_990: 'L3',
  irs_bmf: 'L3',
  candid: 'L3',
  controlled_capture: 'L3',
  independent_eval: 'L4',
};

/**
 * Pure lookup of a source's ladder floor. Unknown / future source values
 * (arriving through an untyped JSONB boundary) fail safe to L0.
 */
export function confidenceToLadderFloor(source: SourceKind): VerificationLevel {
  return SOURCE_FLOOR[source] ?? 'L0';
}

/**
 * True when an evidence value counts as a verbatim span. An empty string and
 * `null` both count as "no span", so e.g. `website_crawl` with `evidence: ''`
 * derives L0, not L1.
 */
function hasEvidenceSpan(evidence: string | null | undefined): boolean {
  return typeof evidence === 'string' && evidence.trim().length > 0;
}

/**
 * Derive the verification level from source, evidence presence, and confidence.
 *
 * Rules (in order):
 *   1. Start from the source floor (unknown source -> L0, fail safe).
 *   2. Document-backed sources (`website_crawl`, `phil_suggestion`) REQUIRE a
 *      verbatim evidence span to reach their L1 floor; without one they fall to
 *      L0.
 *   3. `source_confidence` never raises the level above the floor. It is the
 *      legacy categorical signal, kept side by side with the ordinal ladder and
 *      surfaced separately by callers; it is intentionally NOT used here to
 *      lift a claim. (A `low`-confidence L3 still derives L3; callers render the
 *      low confidence as a secondary, dampening signal.)
 *
 * Never throws: an unrecognized source returns L0.
 */
export function deriveVerificationLevel(
  a: Pick<SourceAttribution, 'source' | 'evidence' | 'source_confidence'>,
): VerificationLevel {
  const floor = confidenceToLadderFloor(a.source);

  // Document-backed sources need a real span to hold their floor.
  if (
    (a.source === 'website_crawl' || a.source === 'phil_suggestion') &&
    !hasEvidenceSpan(a.evidence)
  ) {
    return 'L0';
  }

  return floor;
}

/** Numeric rank of a level (for callers that need to compare / sort). */
export function levelRank(level: VerificationLevel): number {
  return LEVEL_RANK[level];
}

// ─── Attribution helpers ─────────────────────────────────────────────────────

const SOURCE_KINDS: readonly SourceKind[] = [
  'self_attested',
  'irs_990',
  'irs_bmf',
  'candid',
  'website_crawl',
  'phil_suggestion',
  'cross_source',
  'independent_eval',
  'controlled_capture',
];

const SOURCE_CONFIDENCES: readonly SourceConfidence[] = ['low', 'medium', 'high'];

const VERIFICATION_LEVELS: readonly VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];

/** Per-source default confidence when the caller does not supply one. */
const DEFAULT_CONFIDENCE: Record<SourceKind, SourceConfidence> = {
  self_attested: 'low',
  website_crawl: 'medium',
  phil_suggestion: 'medium',
  cross_source: 'high',
  irs_990: 'high',
  irs_bmf: 'high',
  candid: 'high',
  controlled_capture: 'high',
  independent_eval: 'high',
};

function isSourceKind(value: unknown): value is SourceKind {
  return typeof value === 'string' && SOURCE_KINDS.includes(value as SourceKind);
}

function isSourceConfidence(value: unknown): value is SourceConfidence {
  return typeof value === 'string' && SOURCE_CONFIDENCES.includes(value as SourceConfidence);
}

function isVerificationLevel(value: unknown): value is VerificationLevel {
  return typeof value === 'string' && VERIFICATION_LEVELS.includes(value as VerificationLevel);
}

/** True for a valid UTC ISO 8601 timestamp string. */
function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

/**
 * Build a fully formed attribution record with `verification_level` derived.
 *
 * Defaults: `source_confidence` per the source floor table; `ingested_at` to
 * `new Date().toISOString()`; `evidence` to `null`. The derived level honors
 * the honest-framing rules (a self-claim or an evidence-less crawl stays at L0).
 */
export function buildAttribution(input: {
  source: SourceKind;
  source_ref: string;
  source_confidence?: SourceConfidence;
  ingested_at?: string;
  evidence?: string | null;
}): SourceAttribution {
  const source_confidence = input.source_confidence ?? DEFAULT_CONFIDENCE[input.source];
  const evidence = input.evidence ?? null;
  const ingested_at = input.ingested_at ?? new Date().toISOString();
  const verification_level = deriveVerificationLevel({
    source: input.source,
    evidence,
    source_confidence,
  });
  return {
    source: input.source,
    source_ref: input.source_ref,
    source_confidence,
    ingested_at,
    evidence,
    verification_level,
  };
}

/**
 * Validate an unknown value as a `SourceAttribution`. Returns a discriminated
 * result; never throws. An unknown / future `source`, a non-ISO `ingested_at`,
 * or a wrong field type yields `{ ok: false, errors }`. A missing
 * `verification_level` is allowed (legacy rows derive it on demand); when
 * present it must be a valid level.
 */
export function validateAttribution(
  value: unknown,
): { ok: true; value: SourceAttribution } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  if (typeof value !== 'object' || value === null) {
    return { ok: false, errors: ['attribution must be an object'] };
  }
  const v = value as Record<string, unknown>;

  if (!isSourceKind(v.source)) {
    errors.push(`source must be a known SourceKind, got ${JSON.stringify(v.source)}`);
  }
  if (typeof v.source_ref !== 'string' || v.source_ref.length === 0) {
    errors.push('source_ref must be a non-empty string');
  }
  if (!isSourceConfidence(v.source_confidence)) {
    errors.push("source_confidence must be 'low' | 'medium' | 'high'");
  }
  if (!isIsoTimestamp(v.ingested_at)) {
    errors.push('ingested_at must be a valid ISO 8601 timestamp');
  }
  if (!(v.evidence === null || typeof v.evidence === 'string')) {
    errors.push('evidence must be a string or null');
  }
  if (v.verification_level !== undefined && !isVerificationLevel(v.verification_level)) {
    errors.push('verification_level, when present, must be L0..L4');
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: v as unknown as SourceAttribution };
}
