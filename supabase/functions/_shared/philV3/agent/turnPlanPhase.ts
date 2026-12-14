/**
 * The plan phase (Edge / Deno runtime). Track B of the Planning Agent program.
 *
 * One bounded model round-trip BEFORE the ReAct loop, in which the model states
 * its intended steps and gets back what the workspace actually permits.
 *
 * WHY A SEPARATE CALL rather than a forced tool on round one of the main loop:
 * forcing a tool choice disables the streaming seam (`wantsForcedTool` in
 * `loop.ts`), so folding planning into round one would silently stop every
 * planned turn from streaming. A separate call keeps the main loop byte-identical
 * and still streaming, at the cost of one round-trip on the turns that plan.
 *
 * FAIL-SOFT THROUGHOUT. Every failure mode (provider error, no tool call, a
 * malformed plan, an empty plan) returns "no feedback", and the caller proceeds
 * exactly as it does today. A planning phase that can break a turn is worse than
 * no planning phase, so it is built so it cannot.
 *
 * No `any`. The only I/O is the provider call handed in by the caller.
 */

import type { GenerateToolRequest, ProviderToolTurn } from '../providers/types.ts';
import type { AwareToolResponse } from './types.ts';
import { checkTurnPlan, parsePlanSteps } from './turnPlan.ts';
import type { CheckedTurnPlan, OfferedActionTool, PlanStep } from './turnPlan.ts';
import { buildPlanFeedback, buildSubmitPlanTool, SUBMIT_PLAN_TOOL_NAME } from './turnPlanTool.ts';
import { isAblated } from '../ablation.ts';
import type { PhilPlanTier } from '../../philPlanTier.ts';

/** Everything the phase needs, so it stays testable with a fake provider. */
export interface PlanPhaseArgs {
  readonly callProvider: (req: GenerateToolRequest) => Promise<AwareToolResponse>;
  readonly model: string;
  readonly system: string;
  readonly history: readonly ProviderToolTurn[];
  readonly readToolNames: readonly string[];
  readonly actionTools: readonly OfferedActionTool[];
  readonly readsLeft: number;
  readonly stagesLeft: number;
  /** The workspace's canonical plan; absent skips the plan check. */
  readonly planTier?: PhilPlanTier;
  /** Planning is a short structured call; it never needs the answer budget. */
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly wallClockDeadlineMs?: number;
  /**
   * Opaque end-user pseudonym, passed straight to the provider request as
   * `metadata.user_id`. See `AwareTurnArgs.endUserId`; omitted keeps the plan
   * call byte-identical.
   */
  readonly endUserId?: string;
}

/** What the phase produces. `feedback` is '' whenever the turn should proceed unchanged. */
export interface PlanPhaseResult {
  /** The directive to append to the system prompt, or '' for none. */
  readonly feedback: string;
  /** The steps the model proposed, for telemetry. Empty when it did not plan. */
  readonly plan: readonly PlanStep[];
  /** The full check, for telemetry. Null when no usable plan came back. */
  readonly checked: CheckedTurnPlan | null;
  /** Why the phase produced nothing, for telemetry. Null on success. */
  readonly skippedReason: 'provider_error' | 'no_plan_call' | 'empty_plan' | 'ablated' | null;
}

const NO_PLAN: PlanPhaseResult = {
  feedback: '',
  plan: [],
  checked: null,
  skippedReason: null,
};

/** Planning output is a short list; it never needs the answer token budget. */
export const PLAN_PHASE_MAX_TOKENS = 512 as const;

/**
 * Run the plan phase. Never throws: a provider fault resolves to "no plan" and
 * the caller proceeds. Returns feedback only when the check found something
 * worth saying, so a clean plan adds nothing to the prompt.
 */
export async function runPlanPhase(args: PlanPhaseArgs): Promise<PlanPhaseResult> {
  // Ablated (eval only, ablation.ts): no plan round-trip, the loop runs as if unplanned.
  if (isAblated('plan_phase')) return { ...NO_PLAN, skippedReason: 'ablated' };
  let response: AwareToolResponse;
  try {
    response = await args.callProvider({
      model: args.model,
      system: args.system,
      history: [...args.history],
      tools: [buildSubmitPlanTool()],
      maxTokens: args.maxTokens ?? PLAN_PHASE_MAX_TOKENS,
      temperature: args.temperature,
      // FORCE the plan: this call exists only to produce one, and an unforced
      // call would sometimes answer instead, spending a round-trip on prose the
      // caller discards.
      toolChoice: { type: 'tool', name: SUBMIT_PLAN_TOOL_NAME },
      endUserId: args.endUserId,
      ...(typeof args.wallClockDeadlineMs === 'number'
        ? { wallClockDeadlineMs: args.wallClockDeadlineMs }
        : {}),
    });
  } catch {
    return { ...NO_PLAN, skippedReason: 'provider_error' };
  }

  const call = response.toolCalls.find((candidate) => candidate.name === SUBMIT_PLAN_TOOL_NAME);
  if (!call) return { ...NO_PLAN, skippedReason: 'no_plan_call' };

  const plan = parsePlanSteps((call.args as { steps?: unknown }).steps);
  if (plan.length === 0) return { ...NO_PLAN, skippedReason: 'empty_plan' };

  const checked = checkTurnPlan(plan, {
    readToolNames: args.readToolNames,
    actionTools: args.actionTools,
    readsLeft: args.readsLeft,
    stagesLeft: args.stagesLeft,
    ...(args.planTier ? { planTier: args.planTier } : {}),
  });

  return {
    feedback: buildPlanFeedback(checked),
    plan,
    checked,
    skippedReason: null,
  };
}

/**
 * Append plan feedback to a system prompt. Byte-identical when there is none,
 * matching the degrade contract every other directive in this codebase keeps.
 */
export function withPlanFeedback(system: string, feedback: string): string {
  if (feedback.length === 0) return system;
  return `${system}\n\n${feedback}`;
}
