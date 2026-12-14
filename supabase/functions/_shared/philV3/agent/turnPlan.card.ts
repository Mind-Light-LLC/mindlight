/**
 * Turn-plan card assembly (Edge / Deno runtime).
 *
 * Wave 2 Surface: the Track B plan phase already states intended steps before
 * the ReAct loop, but it only writes prompt feedback. This module turns those
 * steps into one `kind: plan` card so the first frame of a multi-step turn is
 * a reviewable plan, not a blank wait. The card is STRUCTURAL: it names what
 * Phil intends to do this turn, not a fact about the org, so it needs no
 * citation. Emitting it writes nothing and sends nothing.
 *
 * Pure proposal + validate here. Live streaming is the optional `onBlockEvent`
 * sink. No I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3Card } from '../envelope.ts';
import type { PhilV3Block } from '../blocks.io.ts';
import { boundBlocks, validateBlock } from '../blocks.io.ts';
import { CARD_CAPS, validateCard } from '../cards.io.ts';
import type { StreamedBlockSink } from '../ndjsonFrames.io.ts';
import type { PlanStep } from './turnPlan.ts';

/** Card kind the renderer maps with the generic summary layout. */
export const TURN_PLAN_CARD_KIND = 'plan' as const;

function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** Numbered step list. Capability first, rationale after a colon when present. */
export function formatTurnPlanSummary(plan: readonly PlanStep[]): string {
  const lines: string[] = [];
  for (const step of plan) {
    const rationale = step.rationale.trim();
    const line =
      rationale.length > 0
        ? `${step.order}. ${step.capability}: ${rationale}`
        : `${step.order}. ${step.capability}`;
    lines.push(line);
  }
  return boundText(lines.join('\n'), CARD_CAPS.summaryMax);
}

/**
 * Assemble the raw plan card. Pure. Empty plan yields null (do not emit a
 * blank "This turn" shell).
 */
export function buildTurnPlanCard(args: {
  plan: readonly PlanStep[];
  idPrefix?: string;
}): PhilV3Card | null {
  if (args.plan.length === 0) return null;
  const prefix =
    typeof args.idPrefix === 'string' && args.idPrefix.trim().length > 0
      ? args.idPrefix.trim()
      : 'turn';
  return {
    id: boundText(`${prefix}-plan`, CARD_CAPS.idMax),
    kind: TURN_PLAN_CARD_KIND,
    title: boundText('This turn', CARD_CAPS.titleMax),
    summary: formatTurnPlanSummary(args.plan),
    data: { kind: 'turn_plan', stepCount: args.plan.length },
  };
}

/** Validate the plan card. Returns null when the builder would drop it. */
export function validateTurnPlanCard(args: {
  plan: readonly PlanStep[];
  idPrefix?: string;
}): PhilV3Card | null {
  const proposal = buildTurnPlanCard(args);
  if (!proposal) return null;
  return validateCard(proposal);
}

/** Prepend a validated plan card block to the answer blocks. Empty plan is a no-op. */
export function prependTurnPlanBlocks(
  plan: readonly PlanStep[] | undefined,
  answerBlocks: readonly PhilV3Block[],
  idPrefix?: string,
): PhilV3Block[] {
  const card = validateTurnPlanCard({ plan: plan ?? [], idPrefix });
  if (!card) return [...answerBlocks];
  const planBlock = validateBlock({ kind: 'card', card });
  if (!planBlock) return [...answerBlocks];
  return boundBlocks([planBlock, ...answerBlocks]);
}

/**
 * Stream the plan card as block index 0. Call AFTER the plan phase and BEFORE
 * the ReAct loop so the first frame of a multi-step turn is the plan. No-op
 * when there is no sink or no usable plan.
 */
export function streamTurnPlanBlock(args: {
  plan: readonly PlanStep[];
  onBlockEvent?: StreamedBlockSink;
  idPrefix?: string;
}): void {
  if (!args.onBlockEvent) return;
  const card = validateTurnPlanCard(args);
  if (!card) return;
  const block = validateBlock({ kind: 'card', card });
  if (!block) return;
  args.onBlockEvent({ phase: 'start', index: 0, kind: 'card' });
  args.onBlockEvent({ phase: 'delta', index: 0, delta: JSON.stringify(block) });
  args.onBlockEvent({ phase: 'end', index: 0 });
}
