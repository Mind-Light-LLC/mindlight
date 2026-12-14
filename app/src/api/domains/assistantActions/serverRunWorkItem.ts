import api from '@api/client';
import { PHIL_OPS_SUPABASE_FUNCTION } from '../intelligence/philSupabaseFunctionNames';
import type { AssistantActionResult } from '../assistantActionsTypes';

/**
 * Work items the SERVER runs once a person approves them (MCP-02b).
 *
 * Most approved drafts run in the browser through `ACTION_HANDLERS`. An
 * edge-action draft (grant submission, for one) cannot: its handler lives on
 * the server and checks the approver's own session there. The bridge marks such
 * a row `{ executable: true, executor: 'edge_action', runOn: 'server' }`, and
 * approving it is one call: `phil-ops` `work-item-run` checks the approver,
 * claims the row so it can never run twice, runs the action as that person, and
 * stamps the outcome. So this path makes none of the client-side approve calls
 * the browser path makes; the server owns every status change.
 *
 * Fails CLOSED: a row is server-run only when all three markers agree.
 */
export function isServerRunDraft(draft: unknown): boolean {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return false;
  const d = draft as Record<string, unknown>;
  return d.executable === true && d.executor === 'edge_action' && d.runOn === 'server';
}

type InvokeResult = { data: unknown; error: { message?: string } | null };
type Invoke = (fn: string, body: Record<string, unknown>) => Promise<InvokeResult>;

const defaultInvoke: Invoke = (fn, body) => api.invoke(fn, body) as Promise<InvokeResult>;

/** Approve and run one server-run work item. Never throws. */
export async function runWorkItemOnServer(
  workItem: { id: string; entity_version?: number | null; capability_key?: string | null },
  invoke: Invoke = defaultInvoke,
): Promise<AssistantActionResult> {
  const executedActionName =
    typeof workItem.capability_key === 'string' ? workItem.capability_key : undefined;
  try {
    const { data, error } = await invoke(PHIL_OPS_SUPABASE_FUNCTION, {
      action: 'work-item-run',
      workItemId: workItem.id,
      expectedEntityVersion: workItem.entity_version ?? null,
    });
    if (error) {
      return {
        success: false,
        data: null,
        message: error.message || 'This item could not be run.',
        executedActionName,
      };
    }
    const row = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    if (row?.status === 'executed') {
      return { success: true, data: row, message: 'Approved and run.', executedActionName };
    }
    const note = typeof row?.resolution_note === 'string' ? row.resolution_note : '';
    return {
      success: false,
      data: row,
      message:
        note || 'The action did not complete. Your approval stands, so you can run it again.',
      executedActionName,
    };
  } catch {
    return {
      success: false,
      data: null,
      message: 'This item could not be run right now. Please try again.',
      executedActionName,
    };
  }
}
