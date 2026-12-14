/**
 * Phil headless run: the contract (Edge / Deno runtime).
 *
 * A headless run is one aware turn with no HTTP request and no user JWT behind
 * it. A scheduled task install enqueues a `phil_jobs` row, the `task_run`
 * handler calls `runPhilHeadless`, and the run acts ON BEHALF OF the installer.
 * Because nobody is present to re-authorize, the entry re-checks the installer,
 * caps the model at the lowest level any party granted, and never executes a
 * write: at most it stages proposals for a human to approve, one approval per
 * run when it proposes several actions (`runBundle.ts`).
 *
 * Types only. No I/O. No `any`. No em dashes.
 */

import type { PhilAutonomyLevel } from '../../philAutonomyPolicy.ts';
import type { GateClient } from '../../philWriteGate.ts';
import type { SkillActionExecutor, SkillRoleName } from '../../taskRuns/skillRoleRunner.ts';
import type { AwareTurnResult } from '../agent/types.ts';
import type { PhilCitation } from '../citation.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import type { WorkItemBridgeContext, WorkItemBridgeOutcome } from '../agent/workItemBridge.ts';

/** How far a widget task may go. Mirrors the install and template vocabulary. */
export type HeadlessLevel = 'suggest' | 'approve' | 'auto';

/** The template a task was installed from. A shared template never exceeds approve. */
export interface HeadlessTemplate {
  maxLevel: HeadlessLevel;
  /** True when the template came from the shared gallery rather than this org. */
  shared: boolean;
}

export interface HeadlessRunInput {
  nonprofitId: string;
  /** The installer. The run acts on their behalf and is re-checked every run. */
  actingUserId: string;
  /** The widget descriptor's instructions, handed to the model as the question. */
  instructions: string;
  /** The descriptor's read scope, passed to the turn so the runner offers only these. */
  reads: readonly string[];
  /** The descriptor's closed action list. Anything else is refused and logged. */
  allowedActions: readonly string[];
  /** The descriptor's limits (send_email, move_money, ...). A covered action is refused. */
  forbids?: readonly string[];
  /** The install level. */
  level: HeadlessLevel;
  template: HeadlessTemplate;
  /** Requested wall-clock budget. Clamped, see `headlessCeiling.ts`. */
  timeBudgetMs: number;
  /** Provenance stamped on every staged item, e.g. `task:<install_id>`. */
  origin: string;
  /** Stable id for this run (the job id), the group key shared by its staged items. */
  runId: string;
  /**
   * The run's durable step cursor (`_shared/taskRuns/steps.ts`). When present,
   * the model turn and the staging write are each one saved step: a retry
   * replays the saved turn (same proposals, no second model call) and re-runs
   * an unsaved staging step under the same key, which the bridge dedupes.
   * Absent, the run behaves exactly as before.
   */
  steps?: HeadlessStepRunner;
  /**
   * The per-skill Postgres role (`phil_skill_*`) resolved server-side from the
   * installed template descriptor (`skillRoleForTaskDescriptor`). Never read
   * from model output.
   */
  skillRole?: SkillRoleName | null;
}

/** The slice of a step cursor the headless entry uses. */
export interface HeadlessStepRunner {
  /** `exec` receives the step's idempotency key, for writes that must be keyed on it. */
  step<T>(
    tool: string,
    args: unknown,
    exec: (ctx: { idempotencyKey: string }) => Promise<T>,
  ): Promise<T>;
}

/** One action the run proposed, with what happened to it. */
export interface HeadlessStagedAction {
  target: string;
  intent: string;
  /** `suggested` at suggest level: reported, nothing written. */
  outcome: 'suggested' | 'staged' | 'duplicate' | 'executed' | 'refused' | 'failed';
  /** Bundled actions (one approval per run) all report the same id. */
  workItemId: string | null;
  /** The run's group key, shared by every item this run staged. */
  groupKey: string;
  /** Why it was refused or failed. Null when it went through. */
  reason: string | null;
}

export type HeadlessRunStatus = 'delivered' | 'blocked' | 'failed';

export interface HeadlessRunResult {
  status: HeadlessRunStatus;
  resultSummary: string;
  citations: PhilCitation[];
  stagedActions: HeadlessStagedAction[];
  /** The effective level after every ceiling was applied. Null when blocked first. */
  effectiveLevel: HeadlessLevel | null;
  reason?: string;
}

/** What the turn port receives. The handler adapts this onto an `AwareRunner`. */
export interface HeadlessTurnRequest {
  nonprofitId: string;
  userId: string;
  question: string;
  reads: readonly string[];
  allowedActions: readonly string[];
}

/** One structured log line. The entry never logs instruction text or record data. */
export interface HeadlessLogEvent {
  event: 'blocked' | 'refused_action' | 'gate_denied' | 'stage_failed' | 'time_budget' | 'failed';
  origin: string;
  runId: string;
  detail: string;
}

export interface HeadlessRunDeps {
  /** Service-role client for the membership re-check and the autonomy read. */
  client: GateClient;
  /** Runs ONE aware turn. Built by the caller over `createAwareRunnerPort`. */
  runTurn: (request: HeadlessTurnRequest) => Promise<AwareTurnResult>;
  /** The workspace autonomy level. Defaults to `loadWorkspaceAutonomy` over a real client. */
  loadAutonomy: (nonprofitId: string) => Promise<PhilAutonomyLevel>;
  /** Stages one action. Production passes `recordStagedWorkItem`. */
  stage: (action: TaskActionV1, ctx: WorkItemBridgeContext) => Promise<WorkItemBridgeOutcome>;
  /**
   * Stages SEVERAL approval-worthy actions from one run as ONE approval.
   * Defaults to `recordRunBundle` (runBundle.ts).
   */
  stageRun?: (
    actions: readonly TaskActionV1[],
    ctx: WorkItemBridgeContext,
  ) => Promise<WorkItemBridgeOutcome>;
  /** The bridge context for this run (service-role db, verified org, acting user). */
  bridgeContext: (input: HeadlessRunInput) => WorkItemBridgeContext;
  /** Structured log sink. Defaults to a JSON line on `console.warn`. */
  log?: (event: HeadlessLogEvent) => void;
  /**
   * Global Phil kill switch (`PHIL_LLM_DISABLED=true`). Defaults to
   * `isPhilLlmDisabled` (`_shared/philLlmHalted.ts`). Checked before a fresh
   * model turn runs so an emergency halt stops scheduled and event-triggered
   * headless widget runs too.
   */
  isLlmDisabled?: () => boolean;
  /**
   * Claims one workspace AI credit (`claim_agent_credit`) before a fresh model
   * turn runs. Fails closed: when `allowed` is false the run finishes
   * `blocked` with `reason: 'quota_exceeded'`; when the ledger throws (after
   * the caller's retry) the run finishes `failed` with `reason: 'quota_unavailable'`.
   */
  claimCredit?: (input: {
    nonprofitId: string;
    actingUserId: string;
    origin: string;
  }) => Promise<{ allowed: boolean; resetAt?: string | null }>;
  /**
   * Executes an eligible action at `auto` inside a `SET LOCAL ROLE <skillRole>`
   * transaction over `PHIL_RUNNER_DB_URL` (`createSkillRoleActionExecutor`).
   * When `PHIL_RUNNER_DB_URL` is unset or cannot connect, returns
   * `fallback_to_stage` so the action is staged for human approval and never
   * falls back to `SUPABASE_DB_URL`.
   */
  executeSkillAction?: SkillActionExecutor;
}
