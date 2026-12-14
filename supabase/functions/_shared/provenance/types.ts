/**
 * Provenance contract — Edge (Deno) runtime.
 *
 * Entity-agnostic generalization of the Mission Ledger per-field provenance
 * shape (`LedgerSourceAttribution` in `_shared/missionLedger/types.ts`) so any
 * transactional entity (programs, grants, financial transactions, later) can
 * carry the same `{ source, source_ref, source_confidence, ingested_at,
 * evidence }` four-tuple-plus-evidence, plus an explicit L0 to L4 verification
 * ladder.
 *
 * DUPLICATION IS INTENTIONAL. This module is mirrored byte-for-shape in
 * `src/types/provenance.ts` (Vite runtime). There is NO cross-runtime import
 * (`src/` <-> `supabase/functions/`) per `.claude/rules/edge-functions.md` and
 * `.claude/rules/supabase.md` ("Edge-mirror types are duplicated on purpose").
 * When you change a shape here, mirror it in `src/types/provenance.ts`; the two
 * test suites assert the same fixtures so a divergence fails one runtime.
 *
 * No schema migration in this slug. The field names are preserved from the live
 * `mission_ledger` JSONB column so a later migration can read existing
 * `source_attribution` rows without a rename.
 */

/**
 * Discriminator for which source produced a claim.
 *
 * The first set mirrors the Mission Ledger `LedgerSourceKind`
 * (`self_attested` is the generalized name for `admin_entry` / `admin_edit` /
 * `manual`). The last three are new to support the upper rungs of the ladder
 * that had no existing token:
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

/**
 * Append-only revision-log event shape (generalization of
 * `mission_ledger_revisions`). Records a single field change with the
 * attribution that justified it. Not persisted by this slug; the type exists so
 * later waves share one shape across runtimes.
 */
export interface RevisionEvent {
  /** Entity column name that changed. */
  field: string;
  /** Prior value, JSON-serializable; null when the field was unset. */
  previous_value: string | null;
  /** New value, JSON-serializable; null when the field was cleared. */
  next_value: string | null;
  /** Attribution backing the new value. */
  attribution: SourceAttribution;
  /** UTC ISO 8601 of when the revision was recorded. */
  recorded_at: string;
}
