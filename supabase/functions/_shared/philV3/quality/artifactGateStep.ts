/**
 * Core step 6b as one call (Edge / Deno runtime).
 *
 * `PhilCore.turn` asks this ONE question between the evidence validator and
 * the commit: may this draft cross the review/staging boundary? The answer is
 * `skip` (not a high-risk action; the turn is byte-identical to before the
 * gate existed), `pass` (a receipt bound to these exact bytes, carried on the
 * staged action so the reviewer sees it), or `block` (honest copy and a
 * bounded audit reason; the loop emits a `blocked` envelope and commits
 * nothing). Kept out of `core.ts` so the loop stays under the modularity cap
 * and reads as a sequence of steps rather than a wall of gate code.
 *
 * No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { SkillDraft } from '../skills/types.ts';
import { evaluateArtifact } from './artifactEvalChecks.ts';
import {
  artifactDigest,
  blockedArtifactText,
  classifyHighRiskAction,
  stagingAuditReason,
  stagingDecision,
  type ArtifactEvalReceipt,
  type HighRiskAction,
} from './artifactEvalGate.ts';

/** What the gate reports, in order: one start naming the action, then one end with the receipt. */
export type ArtifactEvalEvent =
  { phase: 'start'; action: HighRiskAction } | { phase: 'end'; receipt: ArtifactEvalReceipt };

export type ArtifactGateOutcome =
  | { kind: 'skip' }
  | { kind: 'pass'; draft: SkillDraft; reason: string }
  | { kind: 'block'; text: string; reason: string };

export interface ArtifactGateStepArgs {
  skillName: string;
  draft: SkillDraft;
  validatedCitations: PhilV3Citation[];
  valueFidelityOk: boolean;
  correlationId: string;
  now: () => number;
  /** Fired twice per gated turn: start before the evaluator runs, end with the receipt. */
  onEvent?: (event: ArtifactEvalEvent) => void;
}

/**
 * Evaluate, then decide against a fresh digest of the bytes about to stage, so
 * a receipt for other bytes authorizes nothing. The receipt is bound onto an
 * EXISTING draftAction only: a read-only letter stages nothing, and inventing
 * a draftAction for it would invent an apply affordance downstream.
 */
export async function runArtifactGateStep(
  args: ArtifactGateStepArgs,
): Promise<ArtifactGateOutcome> {
  const action = classifyHighRiskAction({
    skillName: args.skillName,
    draftActionKind: args.draft.draftAction?.kind,
  });
  if (!action) return { kind: 'skip' };
  args.onEvent?.({ phase: 'start', action });

  const receipt = await evaluateArtifact({
    action,
    draft: args.draft,
    validatedCitations: args.validatedCitations,
    valueFidelityOk: args.valueFidelityOk,
    correlationId: args.correlationId,
    now: args.now,
  });
  args.onEvent?.({ phase: 'end', receipt });

  const decision = stagingDecision({
    receipt,
    action,
    artifactDigest: await artifactDigest(args.draft),
    correlationId: args.correlationId,
  });
  const reason = stagingAuditReason(decision);
  if (!decision.allowed)
    return { kind: 'block', text: blockedArtifactText(action, decision), reason };

  const draft = args.draft.draftAction
    ? { ...args.draft, draftAction: { ...args.draft.draftAction, evalReceipt: decision.receipt } }
    : args.draft;
  return { kind: 'pass', draft, reason };
}
