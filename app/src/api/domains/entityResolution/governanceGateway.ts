/**
 * Entity resolution - default governance gateway.
 *
 * A merge is a governed write. This adapter routes both ambiguous (human-merge)
 * and high-confidence (auto-merge) decisions through the SAME governed path that
 * `assistantActions.execute` uses for drafts: it creates a `phil_work_items` row
 * (status `pending_approval`) via `intelligenceApi.createWorkItem`. Auto-merge
 * additionally emits an `assistant_action_log` audit entry.
 *
 * It never mutates nonprofit rows directly and never merges without a work item.
 * The merge-apply handler is a later wave; until it lands, even auto-merge stays
 * approval-gated. Injectable so callers and tests can swap the gateway.
 *
 * No `any`.
 */

import { intelligenceApi } from '../intelligence';
import { emitAssistantActionAuditEntry } from '../assistantActions/assistantActionAudit';
import type {
  GovernanceGateway,
  GovernanceOutcome,
  MergeDecision,
  ReconcileContext,
} from './types';

/** Assistant lane used for reconcile work items and audit rows. */
const RECONCILE_ASSISTANT_KEY = 'programs';
const RECONCILE_CAPABILITY_KEY = 'records.reconcile';

type WorkItemMode = 'human_merge' | 'auto_merge';

/** Build a NON-PII work-item title for a decision. */
function buildTitle(decision: MergeDecision, mode: WorkItemMode): string {
  const verb = mode === 'auto_merge' ? 'auto-merge' : 'merge';
  const kind = decision.pair.left.kind;
  return `reconcile ${verb}: ${kind} ${decision.pair.left.id} + ${decision.pair.right.id}`;
}

/** Serialize a decision into a NON-PII draft action payload for the work item. */
function buildDraftAction(decision: MergeDecision, mode: WorkItemMode, ctx: ReconcileContext) {
  return {
    actionName: 'entity-merge',
    mode,
    nonprofitId: ctx.nonprofitId,
    pair: {
      kind: decision.pair.left.kind,
      leftId: decision.pair.left.id,
      rightId: decision.pair.right.id,
      blockKey: decision.pair.blockKey,
    },
    score: decision.score,
    band: decision.band,
    adjudication: decision.adjudication ?? null,
    survivorship: decision.survivorship ?? null,
  };
}

/** Create the governed work item for a decision. */
async function createMergeWorkItem(
  decision: MergeDecision,
  mode: WorkItemMode,
  ctx: ReconcileContext,
): Promise<GovernanceOutcome> {
  const conversationId = ctx.conversationId ?? null;
  const taskId = ctx.taskId ?? null;
  const result = await intelligenceApi.createWorkItem({
    nonprofit_id: ctx.nonprofitId,
    assistant_key: RECONCILE_ASSISTANT_KEY,
    conversation_id: conversationId,
    task_id: taskId,
    capability_key: RECONCILE_CAPABILITY_KEY,
    title: buildTitle(decision, mode),
    description:
      mode === 'auto_merge'
        ? 'High-confidence reconcile match queued for approval before the merge is applied.'
        : 'Ambiguous reconcile pair queued for a human merge decision.',
    status: 'pending_approval',
    priority: mode === 'auto_merge' ? 'normal' : 'low',
    draft_action: buildDraftAction(decision, mode, ctx),
    approval_route: {},
    requested_by: ctx.userId ?? null,
    assigned_to: null,
    trace: {
      schemaVersion: 1,
      kind: 'entity_reconcile_merge',
      mode,
      band: decision.band,
      combinedScore: decision.score.combined,
      enqueuedAt: new Date().toISOString(),
    },
  });

  if (result.error) {
    const message =
      result.error && typeof result.error === 'object'
        ? String((result.error as { message?: unknown }).message ?? result.error)
        : String(result.error);
    return {
      applied: false,
      workItemId: null,
      message: 'Could not enqueue merge work item.',
      error: message,
    };
  }

  const workItemId =
    result.data && typeof result.data === 'object' && 'id' in result.data
      ? String((result.data as { id?: unknown }).id ?? '')
      : null;

  return {
    applied: true,
    workItemId: workItemId && workItemId.length > 0 ? workItemId : null,
    message:
      mode === 'auto_merge'
        ? 'Queued a high-confidence merge for approval (no row was mutated).'
        : 'Queued an ambiguous pair for human merge review.',
  };
}

/**
 * Default governance gateway backed by the existing work-item path. Every write
 * becomes a governed `phil_work_items` row; auto-merge also writes an audit row.
 */
export const defaultGovernanceGateway: GovernanceGateway = {
  enqueueHumanMerge(decision: MergeDecision, ctx: ReconcileContext): Promise<GovernanceOutcome> {
    return createMergeWorkItem(decision, 'human_merge', ctx);
  },

  async recordAutoMerge(
    decision: MergeDecision,
    ctx: ReconcileContext,
  ): Promise<GovernanceOutcome> {
    const outcome = await createMergeWorkItem(decision, 'auto_merge', ctx);
    emitAssistantActionAuditEntry({
      nonprofitId: ctx.nonprofitId,
      auditContext: {
        userId: ctx.userId ?? undefined,
        conversationId: ctx.conversationId ?? null,
        taskId: ctx.taskId ?? null,
        assistantKey: RECONCILE_ASSISTANT_KEY,
      },
      assistantKey: RECONCILE_ASSISTANT_KEY,
      actionName: outcome.applied ? 'entity-auto-merge-queued' : 'entity-auto-merge-failed',
      actionLabel: outcome.message,
      payload: buildDraftAction(decision, 'auto_merge', ctx),
      result: {
        success: outcome.applied,
        workItemId: outcome.workItemId ?? null,
        combinedScore: decision.score.combined,
        resolutions: decision.survivorship?.resolutions ?? [],
        ...(outcome.error ? { error: outcome.error } : {}),
      },
      reversible: false,
    });
    return outcome;
  },
};
