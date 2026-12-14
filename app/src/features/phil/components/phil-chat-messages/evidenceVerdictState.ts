import type { PhilTurnEvidenceVerdict } from '../../runtime/assistant-session/boundEvidenceVerdictClient';

/**
 * Turn a normalized evidence verdict into the compact line rendered at the
 * answer. Pure, so the copy rules are unit-testable without a DOM.
 *
 * The judgement this file encodes is WHEN TO SAY NOTHING, and it is the whole
 * design. The verdict is present on every v3 turn, but most turns have nothing
 * honest to report:
 *
 *   - `enforced: false` means the citation gate was a NO-OP, because the skill
 *     declared no factual claims (a drafting turn, a clarify turn). That is not
 *     "ungrounded", it is "not applicable", and a badge reading either way would
 *     be an assertion the validator never made. Silent.
 *   - `enforced: true` with `factualClaimCount: 0` means the gate ran and the
 *     turn asserted nothing factual. "0 of 0 claims cited" is chrome. Silent.
 *
 * So the grounding line appears only where a factual claim was actually on the
 * line, which is exactly where a reader has something to check. A badge on every
 * turn would be worth nothing on the turn that matters.
 *
 * Value-divergence is judged independently and can fire on a turn with no
 * grounding line at all. That is not an edge case, it is the common one: a
 * read-only money answer FLAGS an out-of-tolerance figure and stays `ok: true`
 * (`validator.monetary.ts`), and a skill may emit a money fact while declaring
 * no `factualClaims`. Gating divergence behind grounding would hide the signal
 * on precisely the turns it was built for.
 */

/** Whether the cited evidence covered every factual claim the turn asserted. */
export type PhilEvidenceGroundingTone = 'grounded' | 'ungrounded';

export interface PhilEvidenceGrounding {
  tone: PhilEvidenceGroundingTone;
  label: string;
  detail: string;
}

export interface PhilEvidenceVerdictNote {
  /** Null when no factual claim was asserted, or the gate never ran. */
  grounding: PhilEvidenceGrounding | null;
  /** Null unless the value rule ran AND found an out-of-tolerance figure. */
  divergence: string | null;
}

function claimsPhrase(cited: number, factual: number): string {
  const noun = factual === 1 ? 'claim' : 'claims';
  return `${cited} of ${factual} ${noun} cited`;
}

/**
 * The grounding half. Returns null when the verdict has nothing to assert (see
 * the header). `citedClaimCount < factualClaimCount` is treated as ungrounded
 * even when the validator said `ok`: partial coverage is not full coverage, and
 * the reader is the one who decides whether the gap matters.
 */
function describeGrounding(verdict: PhilTurnEvidenceVerdict): PhilEvidenceGrounding | null {
  if (!verdict.enforced) return null;
  if (verdict.factualClaimCount <= 0) return null;

  const covered = verdict.citedClaimCount >= verdict.factualClaimCount;
  if (verdict.ok && covered) {
    return {
      tone: 'grounded',
      label: 'Grounded',
      detail: claimsPhrase(verdict.citedClaimCount, verdict.factualClaimCount),
    };
  }

  return {
    tone: 'ungrounded',
    label: 'Not fully grounded',
    // The validator's own sentence when it has one; it names the uncited claims
    // and the source kinds they needed, which is strictly more use than a count.
    detail: verdict.reason ?? claimsPhrase(verdict.citedClaimCount, verdict.factualClaimCount),
  };
}

/**
 * The value-fidelity half: monetary figures Phil stated that did not reconcile
 * to the evidence row he cited for them. `enforced: false` means the skill
 * declared no `monetaryClaims` and the rule never ran, so an empty key list
 * there is silence rather than a clean bill of health.
 */
function describeDivergence(verdict: PhilTurnEvidenceVerdict): string | null {
  const { valueFidelity } = verdict;
  if (!valueFidelity.enforced) return null;
  const keys = valueFidelity.divergentClaimKeys;
  if (keys.length === 0) return null;

  const noun = keys.length === 1 ? 'figure does' : 'figures do';
  return `${keys.length} ${noun} not match the cited record: ${keys.join(', ')}`;
}

/**
 * Derive the compact verdict note for a turn. Returns null when neither half has
 * anything to say, which is the majority of turns and is the point.
 */
export function describeEvidenceVerdict(
  verdict: PhilTurnEvidenceVerdict | null | undefined,
): PhilEvidenceVerdictNote | null {
  if (!verdict) return null;

  const grounding = describeGrounding(verdict);
  const divergence = describeDivergence(verdict);
  if (!grounding && !divergence) return null;

  return { grounding, divergence };
}
