/**
 * Phil monetary value-fidelity rule (Edge / Deno runtime).
 *
 * Axis 2 of the grounding contract (PHIL_FINANCIAL_ACCURACY_SPEC): does the dollar
 * figure Phil EMITS as a factual claim match the value in the EVIDENCE ROW it
 * cites, within tolerance? This is a fidelity check on Phil's own output, distinct
 * from the predicted-vs-actual learning axis. It is split out of `validator.ts`
 * (the 400-line cap) and folded back into the verdict there; `validateEvidence`
 * calls `validateMonetaryFidelity` after the presence / coverage checks.
 *
 * Reuses the divergence ARITHMETIC convention from `philOutcome/grader.ts`
 * (`normalized_error = signed / |evidence|`) and aligns the default tolerance with
 * `connectorGovernance.computeReconciliation` (`amountTolerance = 0.02`) so there
 * is one money tolerance, not two competing ones.
 *
 * Pure. Never throws. No cross-runtime import. No `any`.
 */

import type { PhilCitation } from './citation.ts';
import type { PhilMonetaryFidelity, PhilValueFidelityVerdict } from './envelope.ts';
import type { SkillApprovalClass } from './skills/types.ts';

/**
 * Default monetary tolerance: relative error <= 0.02 (2%). Aligned with
 * `computeReconciliation`'s `amountTolerance` so reconciliation and value-fidelity
 * never disagree on what "close enough" means. Frozen as the single source, the
 * way `LEARNING_WEIGHT_BY_LEVEL` is the single source for learning weights.
 */
export const MONETARY_TOLERANCE = 0.02 as const;

/**
 * Absolute floor (currency units) for near-zero values, so tiny amounts do not
 * trip on rounding. A claim passes when it is within the relative tolerance OR
 * within this absolute floor, whichever is more lenient.
 */
export const MONETARY_ABSOLUTE_FLOOR = 1.0 as const;

/** One declared monetary claim, normalized from `SkillDraft.monetaryClaims`. */
export interface MonetaryClaim {
  claimKey: string;
  statedValue: number;
  citationRef: string;
  tolerance?: number;
}

/**
 * Injectable hook that returns the AUTHORITATIVE numeric value the cited evidence
 * row supports (e.g. the awarded amount on the application / outcome row), or null
 * when it cannot be resolved. Like `ResolveCitation` it must NEVER throw and
 * returns null on doubt. Absent in the spine (no DB): the value rule is then a
 * presence-only no-op and every claim passes. The data-layer slice / phil
 * entrypoint supplies the Supabase-backed impl; tests fake it.
 *
 * Given the citation `ref` the skill declared and the surviving validated
 * citations, the resolver decides which row to read and returns its value.
 */
export type ResolveCitationValue = (args: {
  citationRef: string;
  citations: readonly PhilCitation[];
}) => number | null | Promise<number | null>;

/** A finite number, narrowed from unknown. NaN / Infinity do not count. */
function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

/**
 * Normalize the additive `SkillDraft.monetaryClaims` map into a stable array.
 * Drops entries whose stated value is not a finite number or whose citation ref is
 * blank (a malformed declaration cannot be value-checked and is not silently
 * trusted; it simply does not contribute a passing claim).
 */
export function normalizeMonetaryClaims(
  raw: Record<string, { statedValue: number; citationRef: string; tolerance?: number }> | undefined,
): MonetaryClaim[] {
  if (!raw) return [];
  const out: MonetaryClaim[] = [];
  for (const [claimKey, entry] of Object.entries(raw)) {
    if (!entry) continue;
    const statedValue = asFiniteNumber(entry.statedValue);
    if (statedValue === null) continue;
    if (typeof entry.citationRef !== 'string' || entry.citationRef.trim().length === 0) continue;
    const tolerance = asFiniteNumber(entry.tolerance);
    out.push({
      claimKey,
      statedValue,
      citationRef: entry.citationRef.trim(),
      tolerance: tolerance !== null && tolerance >= 0 ? tolerance : undefined,
    });
  }
  return out;
}

/**
 * Whether a stated value reconciles to the evidence value within tolerance.
 * Within the relative tolerance OR within the absolute floor (the more lenient),
 * so near-zero amounts do not trip on rounding. Mirrors the
 * `computeReconciliation` boundary.
 */
function isWithinTolerance(stated: number, evidence: number, tolerance: number): boolean {
  const absError = Math.abs(stated - evidence);
  if (absError <= MONETARY_ABSOLUTE_FLOOR) return true;
  const denom = Math.abs(evidence);
  if (denom === 0) return absError <= MONETARY_ABSOLUTE_FLOOR;
  return absError / denom <= tolerance;
}

/**
 * Run the value-fidelity rule for one skill draft.
 *
 *   - No declared `monetaryClaims`: a no-op (`enforced: false`, every gate passes).
 *   - No injected `resolveValue`: presence-only (`resolved: false`); each claim is
 *     recorded with a null evidence value and `withinTolerance: true` (unchanged,
 *     matching the absent-`resolveCitation` shape/presence-only path).
 *   - Both present: resolve each cited evidence value and compare. A claim whose
 *     evidence value cannot be resolved (resolver returns null) is treated as
 *     unresolvable and does not trip (never fabricate a mismatch from a missing
 *     value, mirroring the grader's "never invent a number" rule).
 *
 * `ok` is keyed by `approvalClass`: a `read_only` skill FLAGS (stays `ok: true`,
 * surfaces `divergentClaimKeys`); a governed write (`draft` / `commits_on_approve`)
 * BLOCKS (`ok: false`) on any out-of-tolerance claim.
 */
export async function validateMonetaryFidelity(args: {
  approvalClass: SkillApprovalClass;
  monetaryClaims: MonetaryClaim[];
  citations: readonly PhilCitation[];
  resolveValue?: ResolveCitationValue;
}): Promise<PhilValueFidelityVerdict> {
  const { approvalClass, monetaryClaims, citations, resolveValue } = args;

  if (monetaryClaims.length === 0) {
    return { enforced: false, resolved: false, ok: true, claims: [], divergentClaimKeys: [] };
  }

  const resolved = typeof resolveValue === 'function';
  const claims: PhilMonetaryFidelity[] = [];
  const divergentClaimKeys: string[] = [];

  for (const claim of monetaryClaims) {
    const tolerance = claim.tolerance ?? MONETARY_TOLERANCE;
    let evidenceValue: number | null = null;
    if (resolved && resolveValue) {
      try {
        const v = await resolveValue({ citationRef: claim.citationRef, citations });
        evidenceValue = asFiniteNumber(v);
      } catch {
        // A resolver must never throw; if it does we treat the value as
        // unresolvable rather than fabricating a divergence.
        evidenceValue = null;
      }
    }

    const delta = evidenceValue === null ? null : claim.statedValue - evidenceValue;
    const normalizedError =
      evidenceValue === null || evidenceValue === 0
        ? null
        : (claim.statedValue - evidenceValue) / Math.abs(evidenceValue);
    const withinTolerance =
      evidenceValue === null
        ? true
        : isWithinTolerance(claim.statedValue, evidenceValue, tolerance);

    claims.push({
      claimKey: claim.claimKey,
      statedValue: claim.statedValue,
      evidenceValue,
      delta,
      normalizedError,
      tolerance,
      withinTolerance,
    });
    if (!withinTolerance) divergentClaimKeys.push(claim.claimKey);
  }

  // read_only flags-and-proceeds; governed writes block on any divergence.
  const ok = approvalClass === 'read_only' ? true : divergentClaimKeys.length === 0;
  return { enforced: true, resolved, ok, claims, divergentClaimKeys };
}

/**
 * A human-readable reason for an out-of-tolerance value verdict, naming each
 * divergent claim with its stated value, evidence value, and delta. Used by the
 * loop to populate the block / flag reason. Empty string when nothing diverged.
 */
export function describeValueFidelity(verdict: PhilValueFidelityVerdict): string {
  if (verdict.divergentClaimKeys.length === 0) return '';
  const parts = verdict.claims
    .filter((c) => !c.withinTolerance)
    .map((c) => {
      const evidence = c.evidenceValue === null ? 'unknown' : String(c.evidenceValue);
      const delta = c.delta === null ? 'n/a' : String(c.delta);
      return `${c.claimKey}: stated ${c.statedValue}, evidence ${evidence}, delta ${delta}`;
    });
  return `Monetary value diverges from cited evidence: ${parts.join('; ')}.`;
}
