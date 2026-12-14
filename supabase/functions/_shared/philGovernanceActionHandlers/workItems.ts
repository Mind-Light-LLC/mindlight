/**
 * Work-item reads and edits of `philGovernanceActions` (`work-item-list`,
 * `work-item-get`, `work-item-create`, `work-item-update`), moved out of
 * philGovernanceActionHandlers.ts to shrink it toward the modularity cap. That file
 * spreads this map back in at the same position, so the key order and every entry
 * are unchanged. The decision columns and the named-approver rule moved with them and
 * are exported for the approve, reject and execute handlers, which stay in that file
 * because tests read their source text there.
 */
import {
  WORK_ITEM_SELECT_COLUMNS,
  appendGovernanceEvent,
  getEffectiveOperatorRole,
  hasOperatorRole,
  requireOperatorAccess,
} from '../philEnterprise.ts';
import { getAuthenticatedActor, getAuthenticatedUserOnly } from '../philApiSession.ts';
import {
  decideNamedApproverGate,
  decisionColumnsFor,
  namedApproverRefusalMessage,
} from '../philNamedApprover.ts';
import { readOrgClock } from '../philV3/orgClock.io.ts';
import { expectedWorkItemVersion, requireWorkItemVersion } from './workItemVersion.ts';
import { buildWorkItemEdit, workItemPayload } from './workItemEditPolicy.ts';
import { reviseStagedArgs } from './workItemArgEdit.ts';

/**
 * The decision reads need the named-approver columns (T408) on top of the
 * shared list, which lives in philEnterprise.ts outside this cell.
 */
export const WORK_ITEM_DECISION_COLUMNS = `${WORK_ITEM_SELECT_COLUMNS}, escalation_at, decided_out_of_route, decided_out_of_route_reason`;

/**
 * The named-approver rule, applied after the tier floor: the caller is at the
 * floor already; this narrows to the person the route names until the window
 * passes. Throws the client-safe refusal; returns the columns to write.
 */
export const requireNamedApprover = (
  row: { approval_route: Record<string, unknown> | null; escalation_at: string | null },
  membership: { id: string },
) => {
  const decision = decideNamedApproverGate(row, membership);
  if (!decision.allowed) throw new Error(namedApproverRefusalMessage(decision));
  return { decision, columns: decisionColumnsFor(decision) };
};

export const workItemActions = {
  'work-item-list': async (body: Record<string, any>, req: Request) => {
    if (!body.nonprofitId) throw new Error('nonprofitId is required');
    const filters = body.filters || {};
    const limit = Math.min(Math.max((filters.limit as number) || 50, 1), 100);
    const cursor = (filters.cursor as string | null | undefined) || null;

    const { requestSupabase } = await getAuthenticatedActor(req, body.nonprofitId, 'viewer');
    let query = requestSupabase
      .from('phil_work_items')
      .select(WORK_ITEM_SELECT_COLUMNS)
      .eq('nonprofit_id', body.nonprofitId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);

    if (filters.status) query = query.eq('status', filters.status as string);
    if (filters.assistantKey) query = query.eq('assistant_key', filters.assistantKey as string);
    if (filters.conversationId)
      query = query.eq('conversation_id', filters.conversationId as string);
    if (cursor) query = query.lt('created_at', cursor);

    const { data, error } = await query;
    if (error) throw error;

    // The organization's clock at list time, through the member grant the
    // caller already holds, so the card can say "n changes since Phil proposed
    // this" as orgClock minus the item's observed_clock and hand the same number
    // back on approve as what its screen reflected. Fail-soft: null when unknown.
    const orgClock = await readOrgClock(requestSupabase, body.nonprofitId);

    return {
      items: data || [],
      orgClock,
      nextCursor:
        data && data.length === limit
          ? (data[data.length - 1] as { created_at: string })?.created_at || null
          : null,
    };
  },

  'work-item-get': async (body: Record<string, any>, req: Request) => {
    const id = body.id || body.workItemId;
    if (!id) throw new Error('Work item id is required');

    const { requestSupabase } = await getAuthenticatedUserOnly(req);
    const { data, error } = await requestSupabase
      .from('phil_work_items')
      .select(WORK_ITEM_SELECT_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (error || !data) throw error || new Error('Work item not found.');
    return data;
  },

  'work-item-create': async (body: Record<string, any>, req: Request) => {
    const payload = body.payload || {};
    const nonprofitId = (payload.nonprofit_id as string) || body.nonprofitId;
    if (!nonprofitId) throw new Error('nonprofitId is required');

    const { serviceSupabase, user, membership } = await getAuthenticatedActor(
      req,
      nonprofitId,
      'operator',
    );
    const canApprove = hasOperatorRole(membership, 'approver');
    const requestedStatus = (payload.status as string) || 'pending_approval';

    const insertPayload = {
      nonprofit_id: nonprofitId,
      assistant_key: (payload.assistant_key as string | undefined) || 'phil',
      conversation_id: (payload.conversation_id as string | null | undefined) || null,
      task_id: (payload.task_id as string | null | undefined) || null,
      capability_key: (payload.capability_key as string | null | undefined) || null,
      title: (payload.title as string | undefined) || 'Phil work item',
      description: (payload.description as string | null | undefined) || null,
      status:
        ['approved', 'rejected', 'executed'].includes(requestedStatus) && !canApprove
          ? 'pending_approval'
          : requestedStatus,
      priority: (payload.priority as string | undefined) || 'normal',
      draft_action: (payload.draft_action as Record<string, unknown> | undefined) || {},
      approval_route: (payload.approval_route as Record<string, unknown> | undefined) || {},
      trace: {
        ...((payload.trace as Record<string, unknown> | undefined) || {}),
        draftedBy: user.id,
        draftedAt: new Date().toISOString(),
        runtimeVersion: body.runtimeVersion || null,
      },
      requested_by: (payload.requested_by as string | undefined) || user.id,
      assigned_to: (payload.assigned_to as string | null | undefined) || null,
    };

    const created = await serviceSupabase
      .from('phil_work_items')
      .insert(insertPayload)
      .select(WORK_ITEM_SELECT_COLUMNS)
      .single();
    if (created.error) throw created.error;

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: nonprofitId,
      assistant_key: insertPayload.assistant_key,
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'work_item_create',
      target_type: 'phil_work_items',
      target_id: (created.data as { id: string }).id,
      runtime_version: body.runtimeVersion || null,
      route_snapshot: insertPayload.approval_route,
      payload: {
        capabilityKey: insertPayload.capability_key,
        status: insertPayload.status,
      },
    });

    return created.data;
  },

  'work-item-update': async (body: Record<string, unknown>, req: Request) => {
    const payload = workItemPayload(body.payload);
    const id = body.id || body.workItemId || payload.id;
    if (typeof id !== 'string' || !id) throw new Error('Work item id is required');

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
    const nonprofitId = row.nonprofit_id;
    if (typeof nonprofitId !== 'string' || !nonprofitId || row.id !== id) {
      throw new Error('Unable to confirm this work item. Refresh and try again.');
    }
    const membership = await requireOperatorAccess(nonprofitId, user.id, 'operator');
    const version = requireWorkItemVersion(row, expectedWorkItemVersion(body));
    const { patch, previousDecision } = buildWorkItemEdit(row, payload);
    const updated = await serviceSupabase
      .from('phil_work_items')
      .update(patch)
      .eq('nonprofit_id', nonprofitId)
      .eq('entity_version', version)
      .eq('status', row.status)
      .eq('id', id)
      .select(WORK_ITEM_DECISION_COLUMNS)
      .maybeSingle();
    if (updated.error) throw updated.error;
    if (!updated.data) {
      throw new Error('This work item changed since you loaded it. Refresh and try again.');
    }

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: nonprofitId,
      assistant_key: (row.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: membership.id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'work_item_update',
      target_type: 'phil_work_items',
      target_id: id,
      runtime_version: body.runtimeVersion || null,
      route_snapshot: updated.data.approval_route || {},
      payload: {
        previousStatus: row.status,
        nextStatus: updated.data.status,
        ...(previousDecision ? { previousDecision } : {}),
      },
    });

    return updated.data;
  },

  /**
   * A person corrects the staged values of a pending proposal (a misread
   * amount, a vendor name) instead of withdrawing it. The edited args pass the
   * same checks a fresh stage passes (`workItemArgEdit.ts`); the row stays
   * pending under the same approval route, and `draft_action.humanEdits`
   * records who changed what from what.
   */
  'work-item-edit-args': async (body: Record<string, unknown>, req: Request) => {
    const id = body.workItemId || body.id;
    if (typeof id !== 'string' || !id) throw new Error('Work item id is required');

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
    const nonprofitId = row.nonprofit_id;
    if (typeof nonprofitId !== 'string' || !nonprofitId || row.id !== id) {
      throw new Error('Unable to confirm this work item. Refresh and try again.');
    }
    if (row.status !== 'pending_approval') {
      throw new Error('Only a proposal still waiting for approval can be edited.');
    }
    const membership = await requireOperatorAccess(nonprofitId, user.id, 'operator');
    const version = requireWorkItemVersion(row, expectedWorkItemVersion(body));
    const revised = reviseStagedArgs(row.draft_action, body.edits, user.id);
    if (revised.ok === false) throw new Error(revised.error);
    const { patch } = buildWorkItemEdit(row, { draft_action: revised.draftAction });

    const updated = await serviceSupabase
      .from('phil_work_items')
      .update(patch)
      .eq('nonprofit_id', nonprofitId)
      .eq('entity_version', version)
      .eq('status', 'pending_approval')
      .eq('id', id)
      .select(WORK_ITEM_DECISION_COLUMNS)
      .maybeSingle();
    if (updated.error) throw updated.error;
    if (!updated.data) {
      throw new Error('This work item changed since you loaded it. Refresh and try again.');
    }

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: nonprofitId,
      assistant_key: (row.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: membership.id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'work_item_args_edit',
      target_type: 'phil_work_items',
      target_id: id,
      runtime_version: body.runtimeVersion || null,
      route_snapshot: updated.data.approval_route || {},
      payload: { changes: revised.changes, editedBy: user.id },
    });

    return updated.data;
  },
};
