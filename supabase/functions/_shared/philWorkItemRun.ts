/**
 * Run an approved edge-action work item on the server, as the person approving
 * it. MCP-02b-1 + Two-Way Connector Write Execution.
 *
 * WHY THIS EXISTS. A staged proposal whose platform surface runs through
 * `edge_action` (grant submission and two-way connector write capabilities) was
 * written to `phil_work_items` with `executable: false`, because nothing on the
 * server could run a stored row: the only "execute" governance action stamps a
 * result the client sends it. So approving such a row in Needs you did nothing.
 * This module is the missing run step, and it is deliberately the only one.
 *
 * WHAT IT CHECKS, IN ORDER, before anything runs:
 *   1. the caller's own session (the approver's JWT, never a service token)
 *   2. approver tier in the row's organization, then the named-approver gate
 *      and the entity version, exactly as approving the row already does
 *   3. the runtime freshness gate the approve path uses
 *   4. the staged target is on `EDGE_RUNNABLE_ACTIONS` or
 *      `CONNECTOR_WRITE_RUNNABLE_ACTIONS` and has a runner
 *   5. an ATOMIC claim: `pending_approval | approved` -> `executing`, matched on
 *      id, nonprofit, status and the approved version. Concurrent edits and
 *      duplicate claims match no rows and cannot execute stale arguments.
 * Then the runner executes with the approver's own request, so every write gate
 * downstream (`assertPhilWriteAllowed`, actor 'human') sees a person, and the row
 * is stamped `executed`, or returned to `approved` with the failure so it can be
 * run again once the cause is fixed.
 *
 * WHAT IT DOES NOT DO. It never runs `assistant_action` rows (the client path
 * owns those) or `world_model` rows (they wait for the per-skill execution
 * identity, docs/engineering/AGENT_EXECUTION_IDENTITY.md). `record_awarded_grant`
 * and `propose_grant_allocation` are labelled `edge_action` but run as
 * service-role world-model handlers with no idempotency, so they are NOT
 * runnable here despite the label.
 *
 * Every side effect arrives through `WorkItemRunDeps`, so the tests drive the
 * whole sequence with no network and no database.
 *
 * No `any`. No em dashes.
 */
import { CONNECTOR_WRITE_CAPABILITY_NAMES } from './world-model/registry/connectorWriteCapabilities.ts';
import type { PolicyOverride } from './jurisdiction/packs/governedActionRecord.ts';
import { isIsoDate } from './jurisdiction/packs/packTypes.ts';
import {
  evaluateCommitPolicy,
  type CommitPolicyEvaluation,
} from './jurisdiction/packs/policyGate.ts';
import {
  extractWorkItemAction,
  GovernedPolicyDeniedError,
  type EvaluatedWorkItemGate,
  type WorkItemReceiptOutcome,
} from './philGovernanceActionHandlers/governedReceiptHook.ts';

/** Staged targets with dedicated entries in `WORK_ITEM_RUNNERS`. */
export const EDGE_RUNNABLE_ACTIONS = [
  'grant_submit',
  'grant_approve',
  'grant_approval',
  'grant_outcome',
  'expense_categorize',
  'transaction_match',
  'mission_seed',
  'mission_edit',
  'skill_builder',
  'stage_monitor_commit',
  'retire_monitor_commit',
  // Installs an approved widget card; refuses unless `phil.widget_create` is on.
  'stage_widget_create',
] as const;

export type EdgeRunnableAction = (typeof EDGE_RUNNABLE_ACTIONS)[number];

/**
 * Generated two-way connector write capabilities (`<operation>_in_<slug>`) that
 * stage as `edge_action` and execute on approval with deterministic idempotency.
 */
export const CONNECTOR_WRITE_RUNNABLE_ACTIONS: readonly string[] = CONNECTOR_WRITE_CAPABILITY_NAMES;

/**
 * Parse a connector write capability name (`<operation>_in_<slug>`) into its
 * canonical operation and provider slug when the name is registered in
 * `CONNECTOR_WRITE_RUNNABLE_ACTIONS`.
 */
export function parseConnectorWriteTarget(
  target: string,
): { operation: string; provider: string } | null {
  if (!CONNECTOR_WRITE_RUNNABLE_ACTIONS.includes(target)) return null;
  const separator = '_in_';
  const index = target.lastIndexOf(separator);
  if (index <= 0) return null;
  const operation = target.slice(0, index);
  const provider = target.slice(index + separator.length);
  if (!operation || !provider) return null;
  return { operation, provider };
}

export function isRunnableWorkItemTarget(target: string): boolean {
  return (
    (EDGE_RUNNABLE_ACTIONS as readonly string[]).includes(target) ||
    CONNECTOR_WRITE_RUNNABLE_ACTIONS.includes(target)
  );
}

/** What one runner reports. `ok: false` returns the row to `approved` with the reason. */
export type RunnerOutcome = { ok: boolean; result: Record<string, unknown>; failure?: string };

/** Runs one staged action with the approver's own request. */
export type EdgeRunner = (
  args: Record<string, unknown>,
  nonprofitId: string,
  req: Request,
) => Promise<RunnerOutcome>;

export type ConnectorWriteWorkItemInput = {
  workItemId: string;
  nonprofitId: string;
  provider: string;
  operation: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  req: Request;
};

export type ConnectorWriteRunner = (input: ConnectorWriteWorkItemInput) => Promise<RunnerOutcome>;

/** The row fields this module reads. */
export type RunnableRow = {
  id: string;
  entity_version: number | string;
  nonprofit_id: string;
  status: string;
  capability_key: string | null;
  draft_action: unknown;
  assistant_key: string | null;
  approval_route: Record<string, unknown> | null;
  trace: Record<string, unknown> | null;
};

export type ApproverCheck = {
  /** The approver's team member id, for the governance event. */
  membershipId: string;
  actorRole: string;
  /** Decision columns the named-approver gate adds to the update. */
  decisionColumns: Record<string, unknown>;
  runtimeVersion: string;
};

export type WorkItemRunDeps = {
  /** The approver's user id from their own session; throws when there is none. */
  currentUserId: (req: Request) => Promise<string>;
  /** Loads the row through the caller's request client (RLS applies). */
  loadRow: (id: string, req: Request) => Promise<RunnableRow | null>;
  /**
   * Every check approving a row already makes: tier, named approver, entity
   * version, runtime freshness. Throws a refusal; returns a Response when the
   * freshness gate answers with one.
   */
  checkApprover: (
    row: RunnableRow,
    userId: string,
    body: Record<string, unknown>,
    req: Request,
  ) => Promise<ApproverCheck | Response>;
  /** Atomic `pending_approval|approved -> executing`; false when no row matched. */
  claim: (row: RunnableRow, userId: string, check: ApproverCheck) => Promise<boolean>;
  /** Stamps the final status and trace. */
  finish: (
    row: RunnableRow,
    status: 'executed' | 'approved',
    outcome: RunnerOutcome,
    policyEvaluation?: CommitPolicyEvaluation | null,
  ) => Promise<Record<string, unknown>>;
  appendEvent: (event: Record<string, unknown>) => Promise<void>;
  runners: Readonly<Record<string, EdgeRunner>>;
  /**
   * Optional dispatcher for two-way connector write capabilities
   * (`<operation>_in_<slug>`).
   */
  connectorWriteRunner?: ConnectorWriteRunner;
  /**
   * Evaluates jurisdiction pack policy (`US` / `US-CA`) before claiming or
   * running the work item. Defaults to pure `evaluateCommitPolicy` over the row.
   */
  evaluatePolicy?: (
    row: RunnableRow,
    body: Record<string, unknown>,
  ) => Promise<EvaluatedWorkItemGate>;
  /** Persists an idempotent `governed_actions` receipt after successful execution. */
  recordReceipt?: (input: {
    row: RunnableRow;
    approverUserId: string;
    approvedAt: string;
    executedAt: string;
    outcome: RunnerOutcome;
    runtimeVersion: string;
    gate: EvaluatedWorkItemGate;
  }) => Promise<WorkItemReceiptOutcome | null>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The staged action a row carries, when this module may run it. The bridge
 * stores the verbatim TaskAction on every row it could not mark executable
 * (`draft_action.taskAction`), with `executor` naming why.
 */
export function runnableTarget(
  row: Pick<RunnableRow, 'draft_action'>,
): { target: string; args: Record<string, unknown> } | null {
  const draft = row.draft_action;
  if (!isRecord(draft) || draft.executor !== 'edge_action') return null;
  const action = draft.taskAction;
  if (!isRecord(action) || typeof action.target !== 'string') return null;
  if (!isRunnableWorkItemTarget(action.target)) return null;
  return { target: action.target, args: isRecord(action.args) ? action.args : {} };
}

const RUNNABLE_STATUSES = new Set(['pending_approval', 'approved']);

function readTrimmed(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function evaluateDefaultWorkItemPolicy(
  row: RunnableRow,
  body: Record<string, unknown>,
): EvaluatedWorkItemGate {
  const extracted = extractWorkItemAction(row as unknown as Record<string, unknown>);
  const payloadRec = isRecord(body.payload) ? body.payload : null;
  const rawOv = isRecord(body.policyOverride)
    ? body.policyOverride
    : payloadRec && isRecord(payloadRec.policyOverride)
      ? payloadRec.policyOverride
      : null;
  const by = readTrimmed(rawOv?.by);
  const reason = readTrimmed(rawOv?.reason);
  const at = readTrimmed(rawOv?.at);
  const override: PolicyOverride | null =
    by && reason && at && isIsoDate(at) ? { by, reason, at } : null;
  const evaluation = evaluateCommitPolicy({
    org: extracted.draftOrg ?? { jurisdictionCode: 'US', state: null },
    action: extracted.actionName,
    capabilityKey: extracted.capabilityKey,
    payload: extracted.parameters,
    asOf: readTrimmed(body.asOf) ?? readTrimmed(payloadRec?.asOf),
    override,
  });
  if (evaluation.blocked) throw new GovernedPolicyDeniedError(evaluation);
  return { extracted, evaluation };
}

function policyEvaluationSummary(evaluation: CommitPolicyEvaluation): Record<string, unknown> {
  return {
    verdict: evaluation.verdict,
    jurisdiction: evaluation.jurisdiction,
    effectiveDate: evaluation.effectiveDate,
    governedVerb: evaluation.governedVerb,
    clauseRefs: evaluation.clauseRefs,
    blocked: evaluation.blocked,
  };
}

function resolveRunnerForTarget(
  row: RunnableRow,
  staged: { target: string; args: Record<string, unknown> },
  deps: WorkItemRunDeps,
): EdgeRunner | undefined {
  const direct = deps.runners[staged.target];
  if (direct) return direct;
  const parsed = parseConnectorWriteTarget(staged.target);
  if (parsed && deps.connectorWriteRunner) {
    const writeRunner = deps.connectorWriteRunner;
    return (args, nonprofitId, req) =>
      writeRunner({
        workItemId: row.id,
        nonprofitId,
        provider: parsed.provider,
        operation: parsed.operation,
        payload: args,
        idempotencyKey: `phil_work_item:${row.id}`,
        req,
      });
  }
  return undefined;
}

export async function runApprovedWorkItem(
  body: Record<string, unknown>,
  req: Request,
  deps: WorkItemRunDeps,
): Promise<Record<string, unknown> | Response> {
  const id = typeof body.workItemId === 'string' ? body.workItemId.trim() : '';
  if (id.length === 0) throw new Error('Work item id is required');

  const userId = await deps.currentUserId(req);
  const row = await deps.loadRow(id, req);
  if (!row) throw new Error('Work item not found.');
  if (!RUNNABLE_STATUSES.has(row.status)) {
    throw new Error(`This item is ${row.status}, so there is nothing to run.`);
  }

  const check = await deps.checkApprover(row, userId, body, req);
  if (check instanceof Response) return check;

  const staged = runnableTarget(row);
  const runner = staged ? resolveRunnerForTarget(row, staged, deps) : undefined;
  if (!staged || !runner) {
    throw new Error('This item cannot be run from the inbox yet.');
  }

  // Fail closed on jurisdiction policy BEFORE claiming or executing side effects.
  const policyGate = deps.evaluatePolicy
    ? await deps.evaluatePolicy(row, body)
    : evaluateDefaultWorkItemPolicy(row, body);

  const approvedAt = new Date().toISOString();
  if (!(await deps.claim(row, userId, check))) {
    throw new Error('This item was already decided or is running.');
  }

  let outcome: RunnerOutcome;
  try {
    outcome = await runner(staged.args, row.nonprofit_id, req);
  } catch (err) {
    outcome = {
      ok: false,
      result: {},
      failure: err instanceof Error ? err.message.slice(0, 300) : 'The action failed.',
    };
  }

  const executedAt = new Date().toISOString();
  const status = outcome.ok ? 'executed' : 'approved';
  const updated = await deps.finish(row, status, outcome, policyGate.evaluation);
  const receipt =
    outcome.ok && deps.recordReceipt
      ? await deps.recordReceipt({
          row,
          approverUserId: userId,
          approvedAt,
          executedAt,
          outcome,
          runtimeVersion: check.runtimeVersion,
          gate: policyGate,
        })
      : null;

  await deps.appendEvent({
    nonprofit_id: row.nonprofit_id,
    assistant_key: row.assistant_key || 'phil',
    actor_id: userId,
    actor_team_member_id: check.membershipId,
    actor_role: check.actorRole,
    action_name: 'work_item_run',
    target_type: 'phil_work_items',
    target_id: row.id,
    runtime_version: check.runtimeVersion,
    route_snapshot: row.approval_route || {},
    payload: {
      previousStatus: row.status,
      nextStatus: status,
      edgeAction: staged.target,
      ok: outcome.ok,
      failure: outcome.failure ?? null,
      policy_evaluation: policyEvaluationSummary(policyGate.evaluation),
      ...(receipt
        ? {
            governedActionId: receipt.governedActionId,
            receiptStatus: receipt.status,
            receiptHash: receipt.receiptHash,
          }
        : {}),
    },
  });
  return updated;
}
