/**
 * The turn plan (Edge / Deno runtime). Track B of the Planning Agent program.
 *
 * A `TurnPlan` is what Phil intends to do THIS TURN, stated before it does any
 * of it: an ordered list of steps, each naming one capability. The plan is
 * checked against the platform surface registry BEFORE execution, so a step
 * naming something Phil may not do is rejected at plan time with the honest
 * sentence attached, rather than attempted and silently dropped.
 *
 * NAMING. This is deliberately NOT called a planner, and it is unrelated to
 * `_shared/world-model/planning/planner.ts`, which produces a `StrategicPlan`:
 * a ranked set of recommended ACTIONS FOR THE ORGANIZATION (hire, launch a
 * program, pursue a grant) by greedy forward search over org state. That is
 * nonprofit strategy. This is agent task decomposition. The two share a word
 * and nothing else, and conflating them would put two "planners" in one
 * codebase with different meanings. See ADR_TURN_PLAN_VS_STRATEGIC_PLAN.md.
 *
 * WHY VALIDATION IS THE POINT. "Phil understands what it can and cannot do" is
 * a prompt aspiration until something checks it. A plan is checkable: every
 * step names a capability, and every capability either exists in the offered
 * tool set, or is a governed write the registry levels, or is nothing at all.
 * That makes the claim a test rather than a hope.
 *
 * Pure. No I/O, no provider, no DB, no `any`.
 */

import {
  findSurfaceForAction,
  surfaceWriteLevel,
  surfaceWriteReason,
} from '../../platform/surfaceRegistry.ts';
import type { SurfaceWriteLevel } from '../../platform/surfaceTypes.ts';
import { meetsPhilPlanTier, type PhilPlanTier } from '../../philPlanTier.ts';
import { notOnPlanSentence } from '../../planEntitlements.ts';

/** What a step does. `answer` is the terminal step: compose the reply. */
export type PlanStepKind = 'read' | 'write' | 'navigate' | 'answer';

/** One intended step, as the model states it. */
export interface PlanStep {
  /** 1-based position. */
  readonly order: number;
  /** The tool name or governed action id this step would use. */
  readonly capability: string;
  /** One short clause on why this step is in the plan. */
  readonly rationale: string;
}

/** Why a step cannot run, in the vocabulary the caller acts on. */
export type PlanStepRejection =
  /** No such tool and no such governed action. The model invented it. */
  | 'unknown_capability'
  /** A real action the registry levels `none`: Phil may never do it. */
  | 'not_permitted'
  /** A real governed action that is not offered on this turn. */
  | 'not_offered'
  /** A real, permitted action this workspace's plan does not include. */
  | 'not_on_plan'
  /** Real and permitted, but past the turn's read or stage budget. */
  | 'over_budget';

/** The verdict on one step. */
export type PlanStepVerdict =
  | {
      readonly status: 'ok';
      readonly kind: PlanStepKind;
      readonly level: SurfaceWriteLevel | 'read';
    }
  | { readonly status: 'rejected'; readonly reason: PlanStepRejection; readonly message: string };

/** One step paired with its verdict. */
export interface CheckedPlanStep {
  readonly step: PlanStep;
  readonly verdict: PlanStepVerdict;
}

/** An action tool as the loop knows it: a name plus whether it is a real write. */
export interface OfferedActionTool {
  readonly name: string;
  /** `read_only` covers navigation, which stages but changes nothing. */
  readonly risk: 'read_only' | 'write';
}

/** What the plan is checked against: this turn's tools and remaining budget. */
export interface TurnPlanContext {
  readonly readToolNames: readonly string[];
  readonly actionTools: readonly OfferedActionTool[];
  readonly readsLeft: number;
  readonly stagesLeft: number;
  /**
   * The workspace's canonical plan. Absent (an unknown stored plan, or a caller
   * that does not know it) skips the plan check rather than guessing Standard.
   */
  readonly planTier?: PhilPlanTier;
}

/** The result of checking a whole plan. */
export interface CheckedTurnPlan {
  /** Every step with its verdict, in order. */
  readonly steps: readonly CheckedPlanStep[];
  /** The steps that may proceed, in order. */
  readonly admissible: readonly PlanStep[];
  /** Honest sentences for steps Phil may not take. Deduplicated, in order. */
  readonly refusals: readonly string[];
  /** True when at least one step was cut for budget rather than permission. */
  readonly truncated: boolean;
  /** True when every step is admissible. */
  readonly ok: boolean;
}

/** Hard ceiling on plan length, so a runaway plan cannot itself be the problem. */
export const MAX_PLAN_STEPS = 8 as const;

/**
 * Parse a model-supplied plan into `PlanStep[]`. Tolerant by design: a malformed
 * entry is dropped rather than throwing, because a bad plan must degrade to "no
 * plan" (the loop proceeds as it does today), never to a failed turn. Pure.
 */
export function parsePlanSteps(raw: unknown): PlanStep[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanStep[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const capability = typeof record.capability === 'string' ? record.capability.trim() : '';
    if (capability.length === 0) continue;
    const rationale = typeof record.rationale === 'string' ? record.rationale.trim() : '';
    out.push({
      order: out.length + 1,
      capability,
      rationale: rationale.slice(0, 200),
    });
    if (out.length >= MAX_PLAN_STEPS) break;
  }
  return out;
}

/** The terminal step name the model uses to say "now answer". */
export const ANSWER_STEP_CAPABILITY = 'answer' as const;

function reject(reason: PlanStepRejection, message: string): PlanStepVerdict {
  return { status: 'rejected', reason, message };
}

/**
 * The sentence for an action the workspace's plan does not include, or null when
 * the plan covers it, the action names no tier, or the plan is unknown.
 */
function planShortfall(name: string, planTier: PhilPlanTier | undefined): string | null {
  if (!planTier) return null;
  const required = findSurfaceForAction(name)?.writes.find((w) => w.action === name)?.requiredTier;
  if (!required || meetsPhilPlanTier(planTier, required)) return null;
  return notOnPlanSentence(required, planTier);
}

/**
 * Check a plan against the offered tools, the surface registry, and the turn's
 * remaining budget.
 *
 * Budget is spent in plan order, and reads and stages are accounted
 * independently, exactly as the loop accounts them. A step past budget is
 * `over_budget` rather than `not_permitted`: the difference matters, because one
 * is "you may not" and the other is "not this turn", and Phil should say
 * different things.
 */
export function checkTurnPlan(steps: readonly PlanStep[], ctx: TurnPlanContext): CheckedTurnPlan {
  const readNames = new Set(ctx.readToolNames);
  const actionByName = new Map(ctx.actionTools.map((tool) => [tool.name, tool]));

  let readsLeft = Math.max(0, Math.floor(ctx.readsLeft));
  let stagesLeft = Math.max(0, Math.floor(ctx.stagesLeft));

  const checked: CheckedPlanStep[] = [];
  const admissible: PlanStep[] = [];
  const refusals: string[] = [];
  let truncated = false;

  for (const step of steps) {
    const name = step.capability;

    // The terminal step. Always admissible: composing the answer is not gated.
    if (name === ANSWER_STEP_CAPABILITY) {
      checked.push({ step, verdict: { status: 'ok', kind: 'answer', level: 'read' } });
      admissible.push(step);
      continue;
    }

    // A read tool offered this turn.
    if (readNames.has(name)) {
      if (readsLeft <= 0) {
        truncated = true;
        checked.push({
          step,
          verdict: reject('over_budget', `No reads left this turn for "${name}".`),
        });
        continue;
      }
      readsLeft -= 1;
      checked.push({ step, verdict: { status: 'ok', kind: 'read', level: 'read' } });
      admissible.push(step);
      continue;
    }

    const offeredAction = actionByName.get(name);
    const level = surfaceWriteLevel(name);

    // An action tool offered this turn.
    if (offeredAction) {
      // A read-only action tool (navigation) stages but changes nothing, so the
      // registry has no write level for it and none is required.
      if (offeredAction.risk === 'read_only') {
        if (stagesLeft <= 0) {
          truncated = true;
          checked.push({
            step,
            verdict: reject('over_budget', `No action stages left this turn for "${name}".`),
          });
          continue;
        }
        stagesLeft -= 1;
        checked.push({ step, verdict: { status: 'ok', kind: 'navigate', level: 'read' } });
        admissible.push(step);
        continue;
      }

      // A governed write. The registry is the authority even when the tool is
      // offered: offered-but-unlevelled is exactly the defect that made the
      // loop's whole write surface dead, so it fails closed here too.
      if (level === 'none') {
        const message = surfaceWriteReason(name) ?? `"${name}" is not something Phil can do.`;
        refusals.push(message);
        checked.push({ step, verdict: reject('not_permitted', message) });
        continue;
      }
      // The plan, after permission and before budget: "your plan does not
      // include this" is neither "you may never" nor "not this turn".
      const shortfall = planShortfall(name, ctx.planTier);
      if (shortfall) {
        refusals.push(shortfall);
        checked.push({ step, verdict: reject('not_on_plan', shortfall) });
        continue;
      }
      if (stagesLeft <= 0) {
        truncated = true;
        checked.push({
          step,
          verdict: reject('over_budget', `No action stages left this turn for "${name}".`),
        });
        continue;
      }
      stagesLeft -= 1;
      checked.push({ step, verdict: { status: 'ok', kind: 'write', level } });
      admissible.push(step);
      continue;
    }

    // Known to the registry but not offered on this turn. Real, and not now.
    if (level !== 'none' || surfaceWriteReason(name) !== null) {
      // A permitted action the plan lacks reads as the plan, not as "not now".
      const shortfall = level !== 'none' ? planShortfall(name, ctx.planTier) : null;
      if (shortfall) {
        refusals.push(shortfall);
        checked.push({ step, verdict: reject('not_on_plan', shortfall) });
        continue;
      }
      const message =
        surfaceWriteReason(name) ??
        `"${name}" is not available on this turn, so it cannot be part of the plan.`;
      if (level === 'none') refusals.push(message);
      checked.push({
        step,
        verdict: reject(level === 'none' ? 'not_permitted' : 'not_offered', message),
      });
      continue;
    }

    // Nothing by that name anywhere. The model invented a capability.
    checked.push({
      step,
      verdict: reject('unknown_capability', `There is no "${name}" capability.`),
    });
  }

  return {
    steps: checked,
    admissible,
    refusals: [...new Set(refusals)],
    truncated,
    ok: checked.every((entry) => entry.verdict.status === 'ok'),
  };
}
