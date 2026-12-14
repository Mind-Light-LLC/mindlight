/**
 * @module features/artifacts/evidence/citationGovernance
 *
 * When a citation may be re-sealed, and why the answer is not "whenever the
 * highlight is annoying".
 *
 * THE PROBLEM. Re-sealing recomputes `h` and `v` from the current text and the
 * current evidence, which turns any verdict into `traceable`. It is three lines
 * of code and it is the single command that can launder an edited claim back
 * into looking backed. Left as a button, the trust view is decoration within a
 * week: the fastest way to clear a warning becomes pressing the thing that
 * clears warnings.
 *
 * THE RULE, stated as one sentence: re-sealing is always an attributed human
 * judgement, and it is refused outright in the one case where the document
 * would end up asserting something the evidence contradicts.
 *
 * PER VERDICT, and the reasoning, because the shape surprises people:
 *
 *   edited            ALLOWED with attribution. A person rewrote "we served 412"
 *                     as "we supported 412 families". The evidence did not move.
 *                     Whether the new wording is still carried by that row is a
 *                     judgement no machine can make, so a named human makes it.
 *
 *   unsealed          ALLOWED with attribution. Sealed before value hashing
 *                     existed. Adding the value axis is the same judgement:
 *                     nobody can prove the row did not drift in between, so a
 *                     person asserts it.
 *
 *   evidence-changed  REFUSED. This is the case that looks most like it wants a
 *                     re-seal and must not get one. The text still says 412; the
 *                     row now says 407. Re-sealing would make a document
 *                     asserting 412 report as traceable to evidence saying 407,
 *                     which is not a weaker claim, it is a false one. The honest
 *                     moves are to edit the text to match (which lands in
 *                     `edited`, where a human may then re-seal) or to remove the
 *                     citation.
 *
 *   unresolved        REFUSED. The ref points at nothing in this workspace, so
 *                     there is no value to seal against. Sealing would invent a
 *                     provenance that does not exist.
 *
 *   traceable         REFUSED as a no-op. Nothing to re-seal, and permitting it
 *                     would let a caller "refresh" a citation for no stated
 *                     reason, which is how the audit trail fills with noise.
 *
 * Pure. No I/O, no React, no ProseMirror. The refusal lives in one testable
 * predicate so no surface can quietly widen it.
 */

import type { CitationVerdict } from './evidenceVerdict';

/** Whether a re-seal may proceed, and the sentence a UI should show when not. */
export interface ResealDecision {
  allowed: boolean;
  /**
   * Why, in words a nonprofit staffer can act on. Present for both outcomes:
   * an allowed re-seal still needs to tell the person what they are asserting.
   */
  reason: string;
  /** What to do instead, when refused. */
  remedy?: string;
}

/**
 * The governance rule. One place, so "what counts as re-sealable" cannot drift
 * between the editor, a bulk tool, and whatever comes next.
 */
export function canReseal(verdict: CitationVerdict): ResealDecision {
  switch (verdict) {
    case 'edited':
      return {
        allowed: true,
        reason:
          'You are confirming that this rewritten sentence is still carried by the ' +
          'evidence it cites. That is your judgement, and it will be recorded against you.',
      };
    case 'unsealed':
      return {
        allowed: true,
        reason:
          'This citation predates value checking. You are confirming it still matches ' +
          'the data it points at. That is your judgement, and it will be recorded against you.',
      };
    case 'evidence-changed':
      return {
        allowed: false,
        reason:
          'The data behind this changed, but the sentence still states the old figure. ' +
          'Re-sealing would make the document claim the new data supports the old number.',
        remedy: 'Update the sentence to match the data, then confirm it. Or remove the citation.',
      };
    case 'unresolved':
      return {
        allowed: false,
        reason: 'This citation points at something that is no longer in your workspace.',
        remedy: 'Remove the citation, or cite a record that exists.',
      };
    case 'traceable':
      return {
        allowed: false,
        reason: 'This citation already matches both the sentence and the data.',
      };
    default: {
      // Exhaustiveness: a verdict added without a governance decision must fail
      // CLOSED rather than inherit a permissive default.
      const unreachable: never = verdict;
      return {
        allowed: false,
        reason: `Unknown citation state (${String(unreachable)}), so re-sealing is refused.`,
      };
    }
  }
}

/** Who is asserting a re-seal. Required: an unattributed re-seal is not a judgement. */
export interface ResealAttribution {
  /** The acting user's id. */
  userId: string;
  /** Optional note the person typed, carried into the audit record. */
  note?: string;
}

/** True when the attribution is usable. An empty user id is not attribution. */
export function isValidAttribution(attribution: ResealAttribution | null | undefined): boolean {
  return typeof attribution?.userId === 'string' && attribution.userId.trim().length > 0;
}
