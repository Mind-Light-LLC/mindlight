/**
 * assistant_action_log emission for assistantActions.execute / executeWorkItem.
 */

import { intelligenceApi } from '../intelligence';
import { ASSISTANT_NAMES, WRITE_ACTIONS } from '../assistantActionMetadata';
import type {
  AssistantActionAuditContext,
  AssistantActionPayload,
  AssistantActionResult,
} from '../assistantActionsTypes';

export const ASSISTANT_ACTION_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function splitDraftPayloadAndApprovalAssignee(payload: AssistantActionPayload): {
  draftPayload: AssistantActionPayload;
  approvalAssigneeProfileId: string | null;
} {
  const raw = payload.approvalAssigneeProfileId;
  const approvalAssigneeProfileId =
    typeof raw === 'string' && ASSISTANT_ACTION_UUID_RE.test(raw) ? raw : null;
  const draftPayload = { ...payload };
  delete draftPayload.approvalAssigneeProfileId;
  return { draftPayload, approvalAssigneeProfileId };
}

export function buildAssistantActionAuditResult(
  actionName: string,
  result: AssistantActionResult,
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    success: result.success,
    message: result.message,
  };
  if (WRITE_ACTIONS.has(actionName)) {
    return { ...base, data: result.data };
  }
  return {
    ...base,
    isEmpty: result.isEmpty,
    itemCount: Array.isArray(result.data) ? result.data.length : null,
  };
}

/** Persists one row to `assistant_action_log` (RLS requires `user_id === auth.uid()`). */
export function emitAssistantActionAuditEntry(params: {
  nonprofitId: string;
  auditContext: AssistantActionAuditContext;
  assistantKey: string;
  actionName: string;
  actionLabel: string | null;
  payload: AssistantActionPayload;
  result: Record<string, unknown>;
  reversible: boolean;
  /** C1.2: the gate decision that authorised or refused this write. */
  governance?: {
    autonomy_level: string;
    write_level: string;
    actor: 'model' | 'human';
    gate_reason?: string | null;
  };
}): void {
  const userId = params.auditContext.userId;
  if (!userId) {
    console.warn(
      '[assistantActions] Skipping assistant_action_log: missing audit userId for',
      params.actionName,
    );
    return;
  }

  const row: Record<string, unknown> = {
    nonprofit_id: params.nonprofitId,
    user_id: userId,
    user_email: params.auditContext.userEmail ?? null,
    user_name: params.auditContext.userName ?? null,
    assistant_key: params.assistantKey,
    assistant_name: ASSISTANT_NAMES[params.assistantKey as keyof typeof ASSISTANT_NAMES] || 'Phil',
    action_name: params.actionName,
    action_label: params.actionLabel,
    payload: params.payload,
    result: {
      ...params.result,
      ...(params.auditContext.taskId ? { taskId: params.auditContext.taskId } : {}),
      ...(params.governance
        ? {
            autonomy_level: params.governance.autonomy_level,
            write_level: params.governance.write_level,
            actor: params.governance.actor,
            ...(params.governance.gate_reason
              ? { gate_reason: params.governance.gate_reason }
              : {}),
          }
        : {}),
    },
    reversible: params.reversible,
  };

  const conv = params.auditContext.conversationId;
  if (typeof conv === 'string' && ASSISTANT_ACTION_UUID_RE.test(conv)) {
    row.conversation_id = conv;
  }

  void intelligenceApi.logAction(row).then((res) => {
    if (res && typeof res === 'object' && 'error' in res && (res as { error?: unknown }).error) {
      console.warn(
        '[assistantActions] logAction insert failed:',
        (res as { error: unknown }).error,
      );
    }
  });
}
