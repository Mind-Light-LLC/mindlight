/**
 * Phil headless run: what happens to each proposed action (Edge / Deno runtime).
 *
 * Every action passes the same refusals, in order, before anything is written:
 *   - not in `allowedActions`: refused and logged, never staged;
 *   - covered by one of the widget's `forbids` (headlessForbids.ts): refused
 *     and logged, never staged, even when it is allowed;
 *   - `decidePhilWrite` with `actor: 'model'` and the ceiling's autonomy: an
 *     action the capability manifest withholds is refused. Every other verdict
 *     goes to a person, because staging is not a commit and the approver is
 *     gated again when they run it.
 *
 * Then, by level:
 *   - suggest: reported as `suggested`, nothing written;
 *   - approve (and auto, which stages too until the Auto executor exists):
 *     ONE APPROVAL PER RUN (decision 2026-10-08). When two or more surviving
 *     actions are approval-worthy they are staged together as one row
 *     (`runBundle.ts`), and each reports that row's id. A run with one such
 *     action stages it exactly as before, one row through `workItemBridge`.
 *     Every row carries the run's group key and `proposer.origin = origin`.
 *
 * This layer is the SOLE writer of `phil_work_items` rows for a headless run.
 * The aware loop (`runAwareTurn`) that produced the staged actions MUST run
 * with `recordWorkItems: false` (the production wiring in
 * `phil-job-worker/lib/handlers/headlessLive.ts` sets it). Without that opt-out
 * the loop writes one pending row per action mid-turn with a dedupe key
 * disjoint from this layer's bundle, and the inbox holds N+1 approval cards
 * instead of one. The two dedupe keys are disjoint by construction, so dedupe
 * cannot compensate; the opt-out is what makes the guarantee below hold.
 *
 * No `any`. No em dashes.
 */

import type { GovernedActionRow } from '../../jurisdiction/packs/governedActionRecord.ts';
import type { JurisdictionPack, PackCode } from '../../jurisdiction/packs/packTypes.ts';
import type { PolicyOrg } from '../../jurisdiction/packs/policyGate.ts';
import { decidePhilWrite, type PhilWriteMembership } from '../../philWriteGate.ts';
import type { PhilAutonomyLevel } from '../../philAutonomyPolicy.ts';
import { actionWriteLevel } from '../../philCapabilityManifest.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import {
  isApprovalWorthy,
  type WorkItemBridgeContext,
  type WorkItemBridgeOutcome,
} from '../agent/workItemBridge.ts';
import { alwaysNeedsApproval, forbiddenBy } from './headlessForbids.ts';
import { evaluateHeadlessActionPolicy, formatPolicyDenialDetail } from './headlessPolicyGate.ts';
import { recordRunBundle } from './runBundle.ts';
import type {
  HeadlessLevel,
  HeadlessLogEvent,
  HeadlessRunDeps,
  HeadlessRunInput,
  HeadlessStagedAction,
} from './headlessTypes.ts';

export interface RunState {
  input: HeadlessRunInput;
  deps: HeadlessRunDeps;
  level: HeadlessLevel;
  gateAutonomy: PhilAutonomyLevel;
  membership: PhilWriteMembership;
  groupKey: string;
  log: (event: HeadlessLogEvent) => void;
  /** The `stage_actions` step's key (steps.ts); each write derives its row id from it. */
  stepKey?: string;
  org?: PolicyOrg;
  asOf?: string;
  today?: string;
  registry?: ReadonlyMap<PackCode, JurisdictionPack>;
  onGovernedRow?: (row: GovernedActionRow) => void;
}

/** The bridge context, pinned to the verified org and acting user. */
function pinnedContext(run: RunState): WorkItemBridgeContext {
  const { input } = run;
  const base = run.deps.bridgeContext(input);
  return {
    ...base,
    capabilityContext: {
      ...base.capabilityContext,
      nonprofitId: input.nonprofitId,
      userId: input.actingUserId,
    },
    userMessage: input.instructions,
    proposer: {
      origin: input.origin,
      askLabel: 'Task instructions',
      stagedLine: 'Phil staged this from a scheduled task run.',
    },
    groupKey: run.groupKey,
  };
}

/** The context for ONE write of this step: its own key, so each row gets its own id. */
function keyedContext(ctx: WorkItemBridgeContext, run: RunState, part: string) {
  return run.stepKey ? { ...ctx, stepKey: `${run.stepKey}:${part}` } : ctx;
}

type Base = Pick<HeadlessStagedAction, 'target' | 'intent' | 'groupKey' | 'workItemId'>;

function baseOf(action: TaskActionV1, run: RunState): Base {
  return {
    target: action.target,
    intent: action.intent,
    groupKey: run.groupKey,
    workItemId: null,
  };
}

function note(run: RunState, event: HeadlessLogEvent['event'], detail: string): void {
  run.log({ event, origin: run.input.origin, runId: run.input.runId, detail });
}

/** The refusals. Null when the action may go to a person. */
function refusalFor(action: TaskActionV1, run: RunState): HeadlessStagedAction | null {
  const base = baseOf(action, run);
  if (!run.input.allowedActions.includes(action.target)) {
    note(run, 'refused_action', `target=${action.target} not in allowedActions`);
    return { ...base, outcome: 'refused', reason: 'not_in_allowed_actions' };
  }
  const limit = forbiddenBy(action.target, run.input.forbids ?? []);
  if (limit) {
    note(run, 'refused_action', `target=${action.target} forbidden by ${limit}`);
    return { ...base, outcome: 'refused', reason: `forbidden:${limit}` };
  }
  const evaluated = evaluateHeadlessActionPolicy(action, {
    nonprofitId: run.input.nonprofitId,
    actingUserId: run.input.actingUserId,
    runId: run.input.runId,
    org: run.org,
    asOf: run.asOf,
    today: run.today,
    registry: run.registry,
    onGovernedRow: run.onGovernedRow,
  });
  if (evaluated) {
    if (evaluated.blocked) {
      note(run, 'gate_denied', formatPolicyDenialDetail(action.target, evaluated));
      return { ...base, outcome: 'refused', reason: 'policy_blocked' };
    }
    action.args.policyEvaluation = evaluated.governedRow.policy_evaluation;
  }
  const decision = decidePhilWrite({
    action: action.target,
    actor: 'model',
    membership: run.membership,
    autonomy: run.gateAutonomy,
    policy: evaluated?.decision ?? null,
  });
  if (!decision.allowed && decision.reason === 'unmapped_action' && !evaluated) {
    note(run, 'gate_denied', `target=${action.target} reason=${decision.reason}`);
    return { ...base, outcome: 'refused', reason: decision.reason };
  }
  return null;
}

function fromOutcome(
  action: TaskActionV1,
  outcome: WorkItemBridgeOutcome,
  run: RunState,
): HeadlessStagedAction {
  const base = baseOf(action, run);
  switch (outcome.status) {
    case 'queued':
      return {
        ...base,
        outcome: 'staged',
        workItemId: outcome.workItemId,
        reason: null,
      };
    case 'duplicate':
      return {
        ...base,
        outcome: 'duplicate',
        workItemId: outcome.workItemId,
        reason: null,
      };
    case 'skipped':
      note(run, 'refused_action', `target=${action.target} not stageable: ${outcome.reason}`);
      return { ...base, outcome: 'refused', reason: outcome.reason };
    case 'failed':
      note(run, 'stage_failed', `target=${action.target} reason=${outcome.reason}`);
      return { ...base, outcome: 'failed', reason: outcome.reason };
  }
}

/** Every proposed action, in order, with what happened to it. */
export async function stageActions(
  actions: readonly TaskActionV1[],
  run: RunState,
): Promise<HeadlessStagedAction[]> {
  const results: Array<HeadlessStagedAction | null> = actions.map((a) => refusalFor(a, run));
  if (run.level === 'suggest') {
    return actions.map(
      (a, i) => results[i] ?? { ...baseOf(a, run), outcome: 'suggested', reason: null },
    );
  }

  // At Auto, when the server-resolved template carries a provisioned per-skill
  // Postgres role (e.g. phil_skill_gifts_match) and an action does not always
  // require a human (money and outbound always stay at approve), attempt the
  // scoped SET LOCAL ROLE transaction over PHIL_RUNNER_DB_URL. Confirm and
  // none never take that path, at ask, safe, or full: they fall through to
  // staging. Approve-level skill actions still may. If the runner is unset
  // or cannot connect, executeSkillAction returns fallback_to_stage and the
  // action falls through to human approval below (never SUPABASE_DB_URL).
  if (run.level === 'auto' && run.input.skillRole && run.deps.executeSkillAction) {
    for (let i = 0; i < actions.length; i += 1) {
      if (results[i] !== null || alwaysNeedsApproval(actions[i].target)) continue;
      const writeLevel = actionWriteLevel(actions[i].target);
      if (writeLevel === 'confirm' || writeLevel === 'none') continue;
      const stepKey = `${run.stepKey ?? run.input.runId}:a${i}`;
      const execOutcome = await run.deps.executeSkillAction(actions[i], {
        skillRole: run.input.skillRole,
        nonprofitId: run.input.nonprofitId,
        actingUserId: run.input.actingUserId,
        runId: run.input.runId,
        stepKey,
      });
      if (execOutcome.status === 'executed') {
        results[i] = { ...baseOf(actions[i], run), outcome: 'executed', reason: null };
      } else if (execOutcome.status === 'failed') {
        note(run, 'stage_failed', `target=${actions[i].target} reason=${execOutcome.reason}`);
        results[i] = { ...baseOf(actions[i], run), outcome: 'failed', reason: execOutcome.reason };
      }
    }
  }

  const ctx = pinnedContext(run);
  const bundled = actions
    .map((action, index) => ({ action, index }))
    .filter(({ action, index }) => results[index] === null && isApprovalWorthy(action));

  if (bundled.length >= 2) {
    const stageRun = run.deps.stageRun ?? recordRunBundle;
    const outcome = await stageRun(
      bundled.map((b) => b.action),
      keyedContext(ctx, run, 'bundle'),
    );
    for (const { action, index } of bundled) {
      results[index] = fromOutcome(action, outcome, run);
    }
  }

  // Anything left (a single approval-worthy action, or one the bridge will
  // skip as not committing) goes through the one-row path, exactly as before.
  const out: HeadlessStagedAction[] = [];
  for (let i = 0; i < actions.length; i += 1) {
    const done = results[i];
    out.push(
      done ??
        fromOutcome(
          actions[i],
          await run.deps.stage(actions[i], keyedContext(ctx, run, `a${i}`)),
          run,
        ),
    );
  }
  return out;
}
