/**
 * Work-item decision actions of `philGovernanceActions` (`work-item-approve`,
 * `work-item-reject`, `work-item-execute`), extracted from philGovernanceActionHandlers.ts
 * so every file sits well below the modularity cap.
 */
import {
  WORK_ITEM_SELECT_COLUMNS,
  appendGovernanceEvent,
  getEffectiveOperatorRole,
  requireOperatorAccess,
} from '../philEnterprise.ts';
import { getAuthenticatedUserOnly } from '../philApiSession.ts';
import type { IsoDate, JurisdictionPack, PackCode } from '../jurisdiction/packs/packTypes.ts';
import { changesSinceClock } from '../philWorkItemChanges.ts';
import { parseOrgClock } from '../philV3/orgClock.io.ts';
import {
  evaluateWorkItemCommitPolicy,
  recordWorkItemGovernedReceipt,
  type GovernedReceiptClient,
} from './governedReceiptHook.ts';
import { gateFreshRuntime } from './runtimeFreshness.ts';
import { expectedWorkItemVersion, requireWorkItemVersion } from './workItemVersion.ts';
import { WORK_ITEM_DECISION_COLUMNS, requireNamedApprover } from './workItems.ts';

const APPROVE_CLAIM_STATUSES = ['pending_approval'];
const EXECUTE_CLAIM_STATUSES = ['pending_approval', 'approved'];

const asRecord = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const readId = (body: Record<string, unknown>): string => {
  const candidate = body.workItemId || body.id;
  return typeof candidate === 'string' ? candidate : '';
};

export interface WorkItemDecisionDeps {
  readonly getAuth?: typeof getAuthenticatedUserOnly;
  readonly checkOperatorAccess?: typeof requireOperatorAccess;
  readonly recordGovernanceEvent?: typeof appendGovernanceEvent;
  readonly freshRuntimeVersion?: string;
  readonly today?: IsoDate;
  readonly registry?: ReadonlyMap<PackCode, JurisdictionPack>;
}

export const approveOrExecuteWorkItem = async ({
  body,
  req,
  forceExecute = false,
  deps,
}: {
  body: Record<string, unknown>;
  req: Request;
  forceExecute?: boolean;
  deps?: WorkItemDecisionDeps;
}) => {
  const id = readId(body);
  if (!id) throw new Error('Work item id is required');

  const getAuth = deps?.getAuth ?? getAuthenticatedUserOnly;
  const checkAccess = deps?.checkOperatorAccess ?? requireOperatorAccess;
  const recordEvent = deps?.recordGovernanceEvent ?? appendGovernanceEvent;

  const { requestSupabase, serviceSupabase, user } = await getAuth(req);
  const existing = await requestSupabase
    .from('phil_work_items')
    .select(WORK_ITEM_DECISION_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (existing.error || !existing.data) {
    throw existing.error || new Error('Work item not found.');
  }

  const payload = asRecord(body.payload);
  const executedResult = forceExecute
    ? body.executedResult || payload.executedResult
    : body.executedResult || payload.executedResult || null;

  if (forceExecute && !executedResult) {
    throw new Error('executedResult is required');
  }

  const claimableStatuses = executedResult ? EXECUTE_CLAIM_STATUSES : APPROVE_CLAIM_STATUSES;
  if (
    typeof existing.data.status !== 'string' ||
    !claimableStatuses.includes(existing.data.status)
  ) {
    throw new Error(
      executedResult
        ? `This item is ${existing.data.status}, so there is nothing to run.`
        : 'This work item has already been decided and is no longer pending approval. Refresh and try again.',
    );
  }

  const existingRow = existing.data as Record<string, unknown>;
  const nonprofitId = String(existingRow.nonprofit_id ?? '');
  const membership = await checkAccess(nonprofitId, user.id, 'approver');
  const named = requireNamedApprover(
    existingRow as { approval_route: Record<string, unknown> | null; escalation_at: string | null },
    membership as { id: string },
  );
  const version = requireWorkItemVersion(existingRow, expectedWorkItemVersion(body));

  const freshRuntime =
    deps?.freshRuntimeVersion ??
    (await gateFreshRuntime({
      supabase: requestSupabase,
      body,
      nonprofitId,
      profileId: user.id,
      assistantKey: (existingRow.assistant_key as string | null) || null,
      taskId: (existingRow.task_id as string | null) || null,
      conversationId: (existingRow.conversation_id as string | null) || null,
      capabilityKey: (existingRow.capability_key as string | null) || null,
    }));
  if (freshRuntime instanceof Response) return freshRuntime;

  // Fail closed on jurisdiction policy `deny` BEFORE transitioning phil_work_items to `executed`.
  const commitGate = executedResult
    ? await evaluateWorkItemCommitPolicy({
        serviceSupabase: serviceSupabase as unknown as GovernedReceiptClient,
        row: existingRow,
        body,
        today: deps?.today,
        registry: deps?.registry,
      })
    : null;

  const nextStatus = executedResult ? 'executed' : 'approved';
  const nowIso = new Date().toISOString();
  const decisionObservedClock = parseOrgClock(body.observedClock ?? payload.observedClock);
  const resolutionNote =
    (typeof body.resolutionNote === 'string' && body.resolutionNote) ||
    (typeof payload.resolutionNote === 'string' && payload.resolutionNote) ||
    null;

  const updated = await serviceSupabase
    .from('phil_work_items')
    .update({
      status: nextStatus,
      approved_by: user.id,
      approved_at: nowIso,
      executed_at: executedResult ? nowIso : null,
      resolution_note: resolutionNote,
      decision_observed_clock: decisionObservedClock,
      ...named.columns,
      trace: {
        ...asRecord(existingRow.trace),
        executedResult,
        lastApprovedRuntimeVersion: freshRuntime,
        ...(commitGate ? { policyEvaluation: commitGate.evaluation } : {}),
      },
    })
    .eq('nonprofit_id', nonprofitId)
    .eq('entity_version', version)
    .eq('status', existing.data.status)
    .eq('id', id)
    .in('status', claimableStatuses)
    .select(WORK_ITEM_SELECT_COLUMNS)
    .maybeSingle();
  if (updated.error) throw updated.error;
  if (!updated.data) {
    throw new Error(
      'This work item was already decided or is no longer pending approval. Refresh and try again.',
    );
  }

  if (commitGate) {
    await recordWorkItemGovernedReceipt({
      serviceSupabase: serviceSupabase as unknown as GovernedReceiptClient,
      workItemId: id,
      row: existingRow,
      approverUserId: user.id,
      approvedAt: nowIso,
      executedAt: nowIso,
      executedResult,
      runtimeVersion: freshRuntime,
      gate: commitGate,
    });
  }

  const proposalObservedClock = parseOrgClock(existingRow.observed_clock);
  const [changesSince, changedSinceYouLooked] = await Promise.all([
    changesSinceClock(serviceSupabase, nonprofitId, proposalObservedClock),
    changesSinceClock(serviceSupabase, nonprofitId, decisionObservedClock),
  ]);

  await recordEvent(serviceSupabase, {
    nonprofit_id: nonprofitId,
    assistant_key: (existingRow.assistant_key as string | null) || 'phil',
    actor_id: user.id,
    actor_team_member_id: (membership as { id: string }).id,
    actor_role: getEffectiveOperatorRole(membership),
    action_name: executedResult ? 'work_item_execute' : 'work_item_approve',
    target_type: 'phil_work_items',
    target_id: id,
    runtime_version: freshRuntime,
    route_snapshot: asRecord(existingRow.approval_route),
    payload: {
      previousStatus: existing.data.status,
      nextStatus,
      observedClock: proposalObservedClock,
      decisionObservedClock,
      changesSinceProposal: changesSince?.count ?? null,
    },
  });

  return { ...updated.data, changesSince, changedSinceYouLooked };
};

export const workItemDecisionActions = {
  'work-item-approve': async (body: Record<string, unknown>, req: Request) =>
    approveOrExecuteWorkItem({ body, req }),

  'work-item-reject': async (body: Record<string, unknown>, req: Request) => {
    const id = readId(body);
    if (!id) throw new Error('Work item id is required');

    const { requestSupabase, serviceSupabase, user } = await getAuthenticatedUserOnly(req);
    const existing = await requestSupabase
      .from('phil_work_items')
      .select(WORK_ITEM_DECISION_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (existing.error || !existing.data) {
      throw existing.error || new Error('Work item not found.');
    }

    const row = existing.data as Record<string, unknown>;
    const membership = await requireOperatorAccess(row.nonprofit_id as string, user.id, 'approver');
    if (!['pending_approval', 'approved'].includes(row.status as string)) {
      throw new Error('This work item is no longer awaiting a decision. Refresh and try again.');
    }
    const named = requireNamedApprover(
      row as { approval_route: Record<string, unknown> | null; escalation_at: string | null },
      membership as { id: string },
    );
    const version = requireWorkItemVersion(row, expectedWorkItemVersion(body));

    const freshRuntime = await gateFreshRuntime({
      supabase: requestSupabase,
      body,
      nonprofitId: row.nonprofit_id as string,
      profileId: user.id,
      assistantKey: (row.assistant_key as string) || null,
      taskId: (row.task_id as string) || null,
      conversationId: (row.conversation_id as string) || null,
      capabilityKey: (row.capability_key as string) || null,
    });
    if (freshRuntime instanceof Response) return freshRuntime;

    const payload = asRecord(body.payload);
    const rejected = await serviceSupabase
      .from('phil_work_items')
      .update({
        status: 'rejected',
        rejected_at: new Date().toISOString(),
        ...named.columns,
        resolution_note:
          (typeof body.resolutionNote === 'string' && body.resolutionNote) ||
          (typeof payload.resolutionNote === 'string' && payload.resolutionNote) ||
          null,
      })
      .eq('nonprofit_id', row.nonprofit_id)
      .eq('entity_version', version)
      .eq('status', row.status)
      .eq('id', id)
      .select(WORK_ITEM_SELECT_COLUMNS)
      .maybeSingle();
    if (rejected.error) throw rejected.error;
    if (!rejected.data) {
      throw new Error('This work item changed since you loaded it. Refresh and try again.');
    }

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: row.nonprofit_id as string,
      assistant_key: (row.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'work_item_reject',
      target_type: 'phil_work_items',
      target_id: id,
      runtime_version: freshRuntime,
      route_snapshot: asRecord(row.approval_route),
      payload: {
        previousStatus: row.status,
        nextStatus: 'rejected',
      },
    });

    return rejected.data;
  },

  'work-item-execute': async (body: Record<string, unknown>, req: Request) =>
    approveOrExecuteWorkItem({ body, req, forceExecute: true }),
};
