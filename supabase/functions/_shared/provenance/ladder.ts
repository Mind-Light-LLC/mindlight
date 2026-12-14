/**
 * Provenance ladder — Edge (Deno) runtime.
 *
 * Derives the L0 to L4 verification level from `source` (a floor) plus
 * `evidence` presence, then reconciles with `source_confidence`.
 *
 * Honest framing (a first-class principle of the Verified Record plan): the
 * ladder makes weak claims look weak. L0 is the default and the fail-safe.
 * `source_confidence` can LOWER the displayed strength but NEVER raise the
 * ladder above the source floor, and an unknown source fails safe to L0 (the
 * weakest claim), never the strongest. No code path inflates confidence.
 *
 * DUPLICATION IS INTENTIONAL — mirrored in `src/types/provenance.ts`. No
 * cross-runtime import.
 */

import type { SourceAttribution, SourceKind, VerificationLevel } from './types.ts';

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
