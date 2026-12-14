/**
 * Phil evidence validator. The `validate` phase of the thin loop.
 *
 * This is where "evidence is enforced, not decorative" lives (the gap that left
 * legacy envelopes evidence-unenforced). For
 * a skill that declares factual claims, every asserted claim must carry at least
 * one citation of an allowed kind. A failure returns `{ ok: false }`; the loop
 * emits a `blocked` envelope.
 *
 * Scope of THIS slice: SHAPE + presence + allowed-kind + (optional) live-row
 * resolution via an injectable hook. The hook lets the later data-layer slice
 * plug in real row resolution WITHOUT touching the loop or this signature.
 *
 * Axis 2 (value-fidelity, PHIL_FINANCIAL_ACCURACY_SPEC): beyond citation PRESENCE,
 * a money fact's stated value is checked against the value on its cited evidence
 * row. The pure rule lives in `validator.monetary.ts`; this module folds its
 * result into the verdict. A read-only money statement FLAGS an out-of-tolerance
 * divergence (stays `ok`); a governed write BLOCKS unless reconciled.
 *
 * No cross-runtime import. No `any`.
 */

import { isPhilCitation, type PhilCitation } from './citation.ts';
import type { PhilEvidenceVerdict, PhilValueFidelityVerdict } from './envelope.ts';
import type { SkillContract, SkillDraft } from './skills/types.ts';
import {
  describeValueFidelity,
  normalizeMonetaryClaims,
  validateMonetaryFidelity,
  type ResolveCitationValue,
} from './validator.monetary.ts';

/**
 * Optional hook to confirm a citation resolves to a real row. Returns true if
 * the reference is live. Injected by the data-layer slice; absent in this slice
 * (shape/presence enforcement only). Must never throw: return false on doubt.
 */
export type ResolveCitation = (citation: PhilCitation) => boolean | Promise<boolean>;

export interface ValidateArgs {
  contract: SkillContract;
  draft: SkillDraft;
  /** When provided, each citation must also resolve to a live row. */
  resolveCitation?: ResolveCitation;
  /**
   * When provided, each declared `monetaryClaims` entry's stated value is checked
   * against the authoritative value on its cited evidence row (value-fidelity, axis
   * 2). Absent in the spine: the value rule is presence-only and never blocks.
   */
  resolveCitationValue?: ResolveCitationValue;
}

export interface ValidateResult {
  ok: boolean;
  reason: string | null;
  verdict: PhilEvidenceVerdict;
  /** Citations that passed shape (+ resolution); the loop carries these to the envelope. */
  citations: PhilCitation[];
}

function emptyValueFidelity(): PhilValueFidelityVerdict {
  return { enforced: false, resolved: false, ok: true, claims: [], divergentClaimKeys: [] };
}

function buildVerdict(args: {
  enforced: boolean;
  ok: boolean;
  reason: string | null;
  factualClaimCount: number;
  citedClaimCount: number;
  valueFidelity?: PhilValueFidelityVerdict;
}): PhilEvidenceVerdict {
  return {
    enforced: args.enforced,
    ok: args.ok,
    reason: args.reason,
    factualClaimCount: args.factualClaimCount,
    citedClaimCount: args.citedClaimCount,
    valueFidelity: args.valueFidelity ?? emptyValueFidelity(),
  };
}

/**
 * Run the evidence gate for one skill draft.
 *
 * 1. If the contract declares NO factual claims, the gate is a no-op
 *    (`enforced: false, ok: true`); read-only skills pass straight through.
 * 2. Otherwise every CITATION is shape-checked and (if a resolver is given)
 *    resolved; bad citations are dropped.
 * 3. Every ASSERTED factual claim must have >= 1 surviving citation of an
 *    allowed kind. Any uncited asserted claim => `ok: false`.
 *
 * Never throws.
 */
export async function validateEvidence(args: ValidateArgs): Promise<ValidateResult> {
  const { contract, draft } = args;
  const declaredFactual = contract.factualClaims ?? [];

  // (2) Shape-check + optional live resolution; keep only valid, allowed-kind
  // citations. Done UP FRONT (even when no factual claims are declared) so the
  // value-fidelity rule below can resolve a monetary claim's cited evidence row.
  // A skill with empty `factualClaims` may still emit a money fact (e.g.
  // grant_outcome's awarded amount), so the citation pass is not gated on factual
  // claims. The allow-list still applies: a monetary citation must be of an
  // allowed kind to survive (the skill declares the kind in `allowedCitationKinds`).
  const allowed = new Set(contract.allowedCitationKinds ?? []);
  const validCitations: PhilCitation[] = [];
  for (const raw of draft.citations ?? []) {
    if (!isPhilCitation(raw)) continue;
    if (!allowed.has(raw.kind)) continue;
    if (args.resolveCitation) {
      const live = await args.resolveCitation(raw);
      if (!live) continue;
    }
    validCitations.push(raw);
  }

  // (2b) Value-fidelity (axis 2): for each declared monetary claim, compare the
  // stated value against its cited evidence row. read_only flags; governed writes
  // block. A no-op when the skill declared no `monetaryClaims`.
  const valueFidelity = await validateMonetaryFidelity({
    approvalClass: contract.approvalClass,
    monetaryClaims: normalizeMonetaryClaims(draft.monetaryClaims),
    citations: validCitations,
    resolveValue: args.resolveCitationValue,
  });
  const valueReason = valueFidelity.ok ? null : describeValueFidelity(valueFidelity);

  // (1) No factual claims declared: the citation-presence gate is a no-op. The
  // value-fidelity rule may still apply (a governed write that emits an
  // out-of-tolerance money fact blocks even with no factualClaims). Carry the
  // validated citations ONLY when the skill declared monetary claims (so the
  // money fact's evidence pill renders); a non-monetary no-factual-claims turn
  // keeps the prior `citations: []` behavior byte-for-byte.
  if (declaredFactual.length === 0) {
    const hasMonetary = valueFidelity.enforced;
    return {
      ok: valueFidelity.ok,
      reason: valueReason,
      verdict: buildVerdict({
        enforced: false,
        ok: valueFidelity.ok,
        reason: valueReason,
        factualClaimCount: 0,
        citedClaimCount: 0,
        valueFidelity,
      }),
      citations: hasMonetary ? validCitations : [],
    };
  }

  // The claims actually asserted this turn must be a subset of declared ones.
  const asserted = (draft.assertedClaims ?? []).filter((c) => declaredFactual.includes(c));

  // (3) Every asserted factual claim needs at least one surviving citation.
  // Citations do not carry a per-claim key in this slice (that is the
  // grant_draft `cited_evidence[question_id]` concern of the draft skill), so
  // the gate enforces "asserted factual claims present => at least one valid
  // citation present, and none of the asserted claims is left uncovered".
  // Coverage is conservative: zero valid citations with >= 1 asserted claim is
  // the canonical "uncited factual emit" failure.
  const citedClaimCount = validCitations.length > 0 ? asserted.length : 0;

  if (asserted.length > 0 && validCitations.length === 0) {
    const reason =
      `Uncited factual claim(s): ${asserted.join(', ')}. ` +
      `Every factual claim must cite a ${[...allowed].join(' / ')} source.`;
    return {
      ok: false,
      reason,
      verdict: buildVerdict({
        enforced: true,
        ok: false,
        reason,
        factualClaimCount: asserted.length,
        citedClaimCount: 0,
        valueFidelity,
      }),
      citations: [],
    };
  }

  // Presence/coverage passed. Fold the value-fidelity result: a governed write
  // with an out-of-tolerance money fact still fails here (read_only stays ok).
  const ok = valueFidelity.ok;
  const reason = valueReason;
  return {
    ok,
    reason,
    verdict: buildVerdict({
      enforced: true,
      ok,
      reason,
      factualClaimCount: asserted.length,
      citedClaimCount,
      valueFidelity,
    }),
    citations: validCitations,
  };
}

// Re-export the value-fidelity surface so callers import the validate phase from a
// single module (the loop + spine barrel pull `ResolveCitationValue` from here).
export {
  describeValueFidelity,
  normalizeMonetaryClaims,
  validateMonetaryFidelity,
  MONETARY_TOLERANCE,
  MONETARY_ABSOLUTE_FLOOR,
  type MonetaryClaim,
  type ResolveCitationValue,
} from './validator.monetary.ts';
