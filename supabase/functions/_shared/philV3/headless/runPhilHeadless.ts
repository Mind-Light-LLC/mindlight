/**
 * Phil headless run: the entry (Edge / Deno runtime).
 *
 * `runPhilHeadless(input, deps)` runs ONE aware turn for a scheduled task, on
 * behalf of the installer, with nobody watching. The order is the contract:
 *
 *   1. RE-CHECK the acting user before any read. No active team or admins row
 *      with a role means `blocked`, and the model is never called.
 *   2. CEILING. The run's level is the lowest of the workspace autonomy, the
 *      install level and the template maximum (a shared template caps at
 *      approve). See `headlessCeiling.ts`.
 *   3. TURN, inside the time budget. Over budget is `failed`, and a turn that
 *      finishes late stages nothing, because staging only happens after the
 *      race is won.
 *   4. EVERY PROPOSED ACTION, in order, through the refusals and then the
 *      level (`headlessStaging.ts`): suggest writes nothing; approve stages
 *      for a person, ONE APPROVAL PER RUN when several actions are
 *      approval-worthy (`runBundle.ts`), all carrying the run's group key and
 *      `proposer.origin = origin`.
 *
 * AUTO STAGES TOO, for now. No headless executor exists, so a run at auto
 * whose action the gate would let the model commit is still staged for
 * approval. Executing at auto is its own unit of work and must arrive with its
 * own gate tests; until then the most this entry can do is propose.
 *
 * The org and the acting user on every staged row come from the verified
 * input, never from model output. No `any`. No em dashes.
 */

import type { PhilAutonomyLevel } from '../../philAutonomyPolicy.ts';
import { isPhilLlmDisabled, PHIL_HALT_MESSAGE } from '../../philLlmHalted.ts';
import { StepPersistenceError } from '../../taskRuns/steps.ts';
import type { AwareTurnResult } from '../agent/types.ts';
import { PrivateContextAccessError } from '../access/privateContext.ts';
import type { PhilCitation } from '../citation.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { type RunState, stageActions } from './headlessStaging.ts';
import { checkActingMember } from './headlessMembership.ts';
import { clampTimeBudgetMs, effectiveHeadlessLevel, gateAutonomyFor } from './headlessCeiling.ts';
import type {
  HeadlessLevel,
  HeadlessLogEvent,
  HeadlessRunDeps,
  HeadlessRunInput,
  HeadlessRunResult,
} from './headlessTypes.ts';

const MAX_SUMMARY_CHARS = 4000;

const TIMED_OUT = Symbol('headless-time-budget');

/** What a finished turn leaves behind: all a replay needs, JSON-safe. */
interface SavedTurn {
  text: string;
  citations: PhilCitation[];
  stagedActions: TaskActionV1[];
}

/** A turn that ended without an answer. Never saved, so a retry runs the turn again. */
class TurnStopped extends Error {
  constructor(
    readonly event: 'blocked' | 'time_budget' | 'failed',
    readonly reason: string,
    readonly detail = '',
    readonly summary = '',
  ) {
    super(reason);
    this.name = 'TurnStopped';
  }
}

function defaultLog(event: HeadlessLogEvent): void {
  console.warn(`[phil-headless] ${JSON.stringify(event)}`);
}

function result(
  status: HeadlessRunResult['status'],
  resultSummary: string,
  effectiveLevel: HeadlessLevel | null,
  reason?: string,
): HeadlessRunResult {
  return {
    status,
    resultSummary,
    citations: [],
    stagedActions: [],
    effectiveLevel,
    ...(reason ? { reason } : {}),
  };
}

async function withinBudget<T>(work: Promise<T>, budgetMs: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), budgetMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function citationsOf(turn: AwareTurnResult): PhilCitation[] {
  const seen = new Set<string>();
  const out: PhilCitation[] = [];
  for (const source of turn.retrieved) {
    if (!source.citation) continue;
    const key = JSON.stringify(source.citation);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(source.citation);
  }
  return out;
}

export async function runPhilHeadless(
  input: HeadlessRunInput,
  deps: HeadlessRunDeps,
): Promise<HeadlessRunResult> {
  const log = deps.log ?? defaultLog;
  const note = (event: HeadlessLogEvent['event'], detail: string) =>
    log({ event, origin: input.origin, runId: input.runId, detail });

  if (input.origin.trim().length === 0 || input.runId.trim().length === 0) {
    note('failed', 'missing origin or runId');
    return result('failed', '', null, 'invalid_input');
  }

  // 1. The acting user, before any read.
  const member = await checkActingMember(deps.client, input.nonprofitId, input.actingUserId);
  if (member.kind === 'inactive') {
    note('blocked', 'acting user has no active membership with a role');
    return result(
      'blocked',
      'The person who set up this task is no longer an active member of this workspace.',
      null,
      'acting_user_not_active',
    );
  }
  if (member.kind === 'unavailable') {
    note('failed', 'membership check unavailable');
    return result('failed', '', null, 'membership_check_unavailable');
  }

  // 2. The ceiling. An unreadable autonomy setting is the most restrictive one.
  let workspace: PhilAutonomyLevel = 'ask';
  try {
    workspace = await deps.loadAutonomy(input.nonprofitId);
  } catch {
    workspace = 'ask';
  }
  const level = effectiveHeadlessLevel({
    autonomy: workspace,
    installLevel: input.level,
    template: input.template,
  });

  // 3. The turn, inside the budget. A retry replays a persisted checkpoint.
  // If saving failed, the model may run again.
  const budgetMs = clampTimeBudgetMs(input.timeBudgetMs);
  const request = {
    nonprofitId: input.nonprofitId,
    userId: input.actingUserId,
    question: input.instructions,
    reads: input.reads,
    allowedActions: input.allowedActions,
  };
  const boundedTurn = async (): Promise<SavedTurn> => {
    // 2a. Global kill switch (PHIL_LLM_DISABLED=true), checked inside boundedTurn
    // so a replayed step never re-blocks a turn that already finished before halt.
    if ((deps.isLlmDisabled ?? isPhilLlmDisabled)()) {
      throw new TurnStopped('blocked', 'llm_disabled', 'PHIL_LLM_DISABLED=true', PHIL_HALT_MESSAGE);
    }
    // 2b. Workspace AI quota (claim_agent_credit), debited once per fresh model
    // turn. Fails closed: over-quota finishes blocked; ledger failure finishes failed.
    if (deps.claimCredit) {
      let quota: { allowed: boolean; resetAt?: string | null };
      try {
        quota = await deps.claimCredit({
          nonprofitId: input.nonprofitId,
          actingUserId: input.actingUserId,
          origin: input.origin,
        });
      } catch (err) {
        throw new TurnStopped(
          'failed',
          'quota_unavailable',
          `claim_agent_credit threw: ${err instanceof Error ? err.name : 'unknown'}`,
        );
      }
      if (!quota.allowed) {
        throw new TurnStopped(
          'blocked',
          'quota_exceeded',
          `resetAt=${quota.resetAt ?? 'none'}`,
          'This workspace has reached its Phil usage limit for this period, so this scheduled task did not run.',
        );
      }
    }
    const turn = await withinBudget(deps.runTurn(request), budgetMs);
    if (turn === TIMED_OUT) throw new TurnStopped('time_budget', 'time_budget_exceeded');
    if (turn.stop === 'provider_error') {
      throw new TurnStopped('failed', 'provider_error', `code=${turn.errorCode ?? 'none'}`);
    }
    const text = turn.text.trim().slice(0, MAX_SUMMARY_CHARS);
    return { text, citations: citationsOf(turn), stagedActions: turn.stagedActions };
  };
  let saved: SavedTurn;
  try {
    saved = input.steps
      ? await input.steps.step('headless_turn', { ...request, level }, boundedTurn)
      : await boundedTurn();
  } catch (cause) {
    if (cause instanceof StepPersistenceError) throw cause;
    if (cause instanceof PrivateContextAccessError) {
      note('blocked', cause.reason);
      return result('blocked', cause.message, level, cause.reason);
    }
    if (cause instanceof TurnStopped) {
      note(cause.event, cause.event === 'time_budget' ? `exceeded ${budgetMs}ms` : cause.detail);
      if (cause.event === 'blocked') {
        return result('blocked', cause.summary, level, cause.reason);
      }
      return result('failed', '', level, cause.reason);
    }
    note('failed', `turn threw: ${cause instanceof Error ? cause.name : 'unknown'}`);
    return result('failed', '', level, 'turn_failed');
  }

  // 4. Every proposed action, in order. With a step cursor the staging write
  // is one saved step; a ledger failure here propagates (a crash), so the job
  // retries and re-stages under the same key, which the bridge dedupes.
  const run: RunState = {
    input,
    deps,
    level,
    gateAutonomy: gateAutonomyFor(level, workspace),
    membership: member.membership,
    groupKey: `headless:${input.runId}`,
    log,
  };
  const stage = (ctx?: { idempotencyKey: string }) =>
    stageActions(saved.stagedActions, ctx ? { ...run, stepKey: ctx.idempotencyKey } : run);
  const stagedActions = input.steps
    ? await input.steps.step('stage_actions', { actions: saved.stagedActions, level }, stage)
    : await stage();

  return {
    status: 'delivered',
    resultSummary: saved.text.trim().slice(0, MAX_SUMMARY_CHARS),
    citations: saved.citations,
    stagedActions,
    effectiveLevel: level,
  };
}
