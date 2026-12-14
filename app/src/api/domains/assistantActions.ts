/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ASSISTANT ACTIONS API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Maps assistant action intents to real API calls.
 * Phil can trigger real platform operations and
 * domain-specific CRUD operations through conversational flows.
 *
 * When data is empty, handlers return helpful guidance on how to populate
 * that data (integrations, manual entry, imports, etc.)
 *
 * Usage:
 *   import { assistantActions } from '@/api/domains/assistantActions';
 *   const result = await assistantActions.execute('event-create', data, nonprofitId, auditContext, options);
 *   // Trusted immediate execution: options `{ allowUnsafePayloadKeys: true }` (never from model tool cards).
 */

import { intelligenceApi } from './intelligence';
import {
  sanitizeToolOriginatedAssistantPayload,
  stripAssistantActionBypassFlags,
  type AssistantActionExecuteOptions,
} from './assistantActionSanitize';
import {
  ACTION_CAPABILITY_KEYS,
  ASSISTANT_NAMES,
  WRITE_ACTIONS,
  buildWorkItemMessage,
  checkActionCapability,
} from './assistantActionMetadata';
import { ACTION_HANDLERS } from './assistantActions/actionHandlersRegistry';
import { authorizeModelWrite } from './assistantActions/authorizeModelWrite';
import { EDGE_MODEL_WRITE_ACTIONS, executeModelWrite } from './assistantActions/executeModelWrite';
import type { ModelWriteDecision } from './assistantActions/authorizeModelWrite';
import { resolveWorkItemDraftExecution } from './assistantActions/resolveWorkItemDraftExecution';
import { canExecuteWorkItemDraft } from './assistantActions/canExecuteWorkItemDraft';
import { isServerRunDraft, runWorkItemOnServer } from './assistantActions/serverRunWorkItem';
import { resolveGrantSaveContext } from './assistantActions/resolveGrantSaveContext';
import {
  buildAssistantActionAuditResult,
  emitAssistantActionAuditEntry,
  splitDraftPayloadAndApprovalAssignee,
} from './assistantActions/assistantActionAudit';
import type {
  AssistantActionAuditContext,
  AssistantActionPayload,
  AssistantActionResult,
} from './assistantActionsTypes';

export type {
  AssistantActionAuditContext,
  AssistantActionPayload,
  AssistantActionResult,
} from './assistantActionsTypes';

// ── Public API ──────────────────────────────────────────────────────────

export const assistantActions = {
  /**
   * Execute an assistant action by name.
   * @param actionName - The action to execute (e.g. 'event-create')
   * @param payload - Action-specific data (untrusted at boundary)
   * @param nonprofitId - The nonprofit context
   * @param auditContext - Optional user/thread fields for audit and drafts
   * @param options - `allowUnsafePayloadKeys`: only for trusted UI; model/tool paths must omit or set false
   */
  execute: async (
    actionName: string,
    payload: AssistantActionPayload = {},
    nonprofitId: string,
    auditContext: AssistantActionAuditContext = {},
    options: AssistantActionExecuteOptions = {},
  ): Promise<AssistantActionResult> => {
    const allowBypass =
      options.allowUnsafePayloadKeys === true && options.fromAiToolSuggestion !== true;
    let effectivePayload: AssistantActionPayload = allowBypass
      ? payload
      : stripAssistantActionBypassFlags(payload);
    if (options.fromAiToolSuggestion === true) {
      effectivePayload = sanitizeToolOriginatedAssistantPayload(actionName, effectivePayload);
    }

    const handler = ACTION_HANDLERS[actionName];
    if (!handler) {
      return {
        success: false,
        data: null,
        message: `I don't have a handler for "${actionName}" yet. This capability is coming soon.`,
      };
    }
    try {
      const assistantKey =
        auditContext.assistantKey ||
        (actionName.startsWith('grant-') ? 'grants' : actionName.split('-')[0]);
      // Permission gate. It runs before the draft branch as well as before the
      // handler, because drafting is not free: a work item carries the payload
      // (donor PII, financial figures) into `phil_work_items` and queues an act
      // attributed to the requester. A caller who may not run the action may not
      // stage it either. Reads are untouched; only WRITE_ACTIONS and actions
      // carrying a capability key reach the gate, and an unmapped one is denied.
      const capabilityDecision = await checkActionCapability(actionName, nonprofitId);
      if (!capabilityDecision.allowed) {
        emitAssistantActionAuditEntry({
          nonprofitId,
          auditContext,
          assistantKey,
          actionName: `${actionName}-capability-denied`,
          actionLabel: capabilityDecision.message,
          payload: effectivePayload,
          result: {
            success: false,
            reason: capabilityDecision.reason,
            capabilityKey: ACTION_CAPABILITY_KEYS[actionName] || null,
          },
          reversible: false,
        });
        return { success: false, data: null, message: capabilityDecision.message };
      }

      const missingRequiredInput = actionName === 'team-invite' && !effectivePayload.email;
      const validationResult =
        actionName === 'grant-save-to-workspace'
          ? await resolveGrantSaveContext(effectivePayload, nonprofitId)
          : { success: true, message: '' };
      if (!validationResult.success) {
        return {
          success: false,
          data: null,
          message: validationResult.message,
        };
      }
      // Model-initiated writes consult the server gate (C1.1). Actor and
      // autonomy are forced on the Edge; a denial or an unreachable gate
      // drafts. A trusted human "run now" (allowUnsafePayloadKeys) skips
      // this path because that caller is the person, not the model.
      const consultsModelGate =
        WRITE_ACTIONS.has(actionName) && !missingRequiredInput && !allowBypass;
      let modelDecision: ModelWriteDecision | null = null;
      let edgeCommit: Awaited<ReturnType<typeof executeModelWrite>>['result'] = null;
      if (consultsModelGate && EDGE_MODEL_WRITE_ACTIONS.has(actionName)) {
        const committed = await executeModelWrite({
          action: actionName,
          nonprofitId,
          payload: effectivePayload,
        });
        modelDecision = committed.decision;
        edgeCommit = committed.result;
      } else if (consultsModelGate) {
        modelDecision = await authorizeModelWrite({ action: actionName, nonprofitId });
      }
      const shouldDraftForApproval = consultsModelGate && !modelDecision?.allowed;
      const governance = modelDecision
        ? {
            autonomy_level: modelDecision.autonomy,
            write_level: modelDecision.level,
            actor: 'model' as const,
            gate_reason: modelDecision.reason,
          }
        : undefined;

      if (shouldDraftForApproval) {
        const capabilityKey = ACTION_CAPABILITY_KEYS[actionName] || `${assistantKey}.write`;
        const routeResult = await intelligenceApi.resolveCapabilityRoute(
          nonprofitId,
          capabilityKey,
        );
        const route = routeResult.data || null;
        const draftTitle =
          (typeof effectivePayload.name === 'string' && effectivePayload.name) ||
          (typeof effectivePayload.title === 'string' && effectivePayload.title) ||
          (typeof effectivePayload.eventName === 'string' && effectivePayload.eventName) ||
          (typeof effectivePayload.email === 'string' && effectivePayload.email) ||
          actionName.replace(/-/g, ' ');

        const conversationId =
          auditContext.conversationId ??
          (typeof effectivePayload.conversationId === 'string'
            ? effectivePayload.conversationId
            : null);
        const taskId =
          auditContext.taskId ??
          (typeof effectivePayload.taskId === 'string' ? effectivePayload.taskId : null);

        const { draftPayload, approvalAssigneeProfileId } =
          splitDraftPayloadAndApprovalAssignee(effectivePayload);
        const assignedTo =
          approvalAssigneeProfileId || route?.owner?.assignment?.profile_id || null;

        const workItemResult = await intelligenceApi.createWorkItem({
          nonprofit_id: nonprofitId,
          assistant_key: assistantKey,
          conversation_id: conversationId,
          task_id: taskId,
          capability_key: capabilityKey,
          title: `${actionName.replace(/-/g, ' ')}: ${draftTitle}`,
          description: `Drafted by ${ASSISTANT_NAMES[assistantKey] || 'Phil'} for approval before execution.`,
          status: 'pending_approval',
          priority: 'normal',
          draft_action: {
            actionName,
            payload: draftPayload,
            nonprofitId,
            auditContext,
          },
          approval_route: route || {},
          requested_by: auditContext.userId || null,
          assigned_to: assignedTo,
          trace: {
            schemaVersion: 1,
            kind: 'client_action_draft',
            draftedAt: new Date().toISOString(),
            assistantKey,
            conversationId,
            taskId,
            // Null rather than absent when unknown, so a reader can tell "this
            // caller had nothing to say" from "this predates the field".
            origin: auditContext.origin ?? null,
          },
        });

        if (!workItemResult.error) {
          emitAssistantActionAuditEntry({
            nonprofitId,
            auditContext,
            assistantKey,
            actionName: `${actionName}-draft`,
            actionLabel: `Drafted ${actionName} for approval`,
            payload: draftPayload,
            result: {
              workItemId: workItemResult.data?.id,
              capabilityKey,
            },
            reversible: false,
            ...(governance ? { governance } : {}),
          });
        } else {
          emitAssistantActionAuditEntry({
            nonprofitId,
            auditContext,
            assistantKey,
            actionName: `${actionName}-draft-failed`,
            actionLabel: `Could not store ${actionName} approval draft`,
            payload: draftPayload,
            result: {
              capabilityKey,
              error:
                workItemResult.error && typeof workItemResult.error === 'object'
                  ? String((workItemResult.error as Error)?.message || workItemResult.error)
                  : String(workItemResult.error ?? 'unknown'),
            },
            reversible: false,
            ...(governance ? { governance } : {}),
          });
        }

        return {
          success: !workItemResult.error,
          data: workItemResult.data,
          message: workItemResult.error
            ? `I prepared the action, but I could not store the approval draft: ${workItemResult.error.message}`
            : buildWorkItemMessage(
                route,
                `Drafted **${draftTitle}** as a pending action instead of executing it immediately.`,
              ),
        };
      }

      const result =
        consultsModelGate && EDGE_MODEL_WRITE_ACTIONS.has(actionName)
          ? (edgeCommit ?? {
              success: false,
              data: null,
              message: 'This change needs your approval before Phil can make it.',
            })
          : await handler(effectivePayload, nonprofitId);

      emitAssistantActionAuditEntry({
        nonprofitId,
        auditContext,
        assistantKey,
        actionName: result.success ? actionName : `${actionName}-failed`,
        actionLabel: result.message,
        payload: effectivePayload,
        result: buildAssistantActionAuditResult(actionName, result),
        reversible: WRITE_ACTIONS.has(actionName) && result.success === true,
        ...(governance ? { governance } : {}),
      });

      return result;
    } catch (err) {
      console.error(`[AssistantAction] ${actionName} failed:`, err);
      emitAssistantActionAuditEntry({
        nonprofitId,
        auditContext,
        assistantKey:
          auditContext.assistantKey ||
          (actionName.startsWith('grant-') ? 'grants' : actionName.split('-')[0]),
        actionName: `${actionName}-exception`,
        actionLabel: 'Assistant action raised an exception',
        payload: effectivePayload,
        result: {
          error: err instanceof Error ? err.message : String(err),
        },
        reversible: false,
      });
      return {
        success: false,
        data: null,
        message: `Something went wrong while running that action. This usually means a connection issue or a permissions problem.\n\n**Try these steps:**\n1. Check that you're logged in and your session is active\n2. Refresh the page and try again\n3. If this keeps happening, check Settings > Integrations for any disconnected services`,
      };
    }
  },

  /** Check if an action exists. */
  hasAction: (actionName: string) => !!ACTION_HANDLERS[actionName],

  /** Whether a pending draft would still run if approved. See the module for why. */
  canExecuteWorkItemDraft,

  executeWorkItem: async (
    workItemId: string,
    auditContext: AssistantActionAuditContext = {},
  ): Promise<AssistantActionResult> => {
    const { data: workItem, error } = await intelligenceApi.getWorkItemById(workItemId);
    if (error || !workItem) {
      return {
        success: false,
        data: null,
        message: 'I could not find that work item anymore.',
      };
    }

    // Server-run drafts (approved edge actions) skip every browser step below:
    // phil-ops checks the approver, claims the row, runs it, and stamps it.
    if (isServerRunDraft(workItem.draft_action)) {
      return runWorkItemOnServer({ ...workItem, id: workItemId });
    }

    // Refuse an already-decided row before approving or running anything. The
    // server-side `work-item-approve` gate enforces this atomically too, but this
    // read stops a stale Approve button (another approver or tab already decided)
    // from re-running the side effect, mirroring the server-run claim in
    // phil-ops/lib/workItemRunners.ts. Only `pending_approval` passes: the plain
    // approve below claims a pending row and nothing else, so an `approved` row
    // would be refused there anyway, and saying so here gives the accurate
    // reason instead of a permission message.
    if (workItem.status !== 'pending_approval') {
      return { success: false, data: null, message: 'This action has already been decided.' };
    }

    const resolved = resolveWorkItemDraftExecution(workItemId, workItem);
    if (!resolved) {
      return {
        success: false,
        data: null,
        message: 'This draft action no longer has an execution handler.',
      };
    }
    const { actionName, payload, nonprofitId } = resolved;

    const handler = ACTION_HANDLERS[actionName];

    const workItemAuditContext: AssistantActionAuditContext = {
      ...auditContext,
      conversationId:
        auditContext.conversationId ??
        (typeof workItem.conversation_id === 'string' ? workItem.conversation_id : null),
      taskId:
        auditContext.taskId ?? (typeof workItem.task_id === 'string' ? workItem.task_id : null),
    };

    if (!handler) {
      return {
        success: false,
        data: null,
        message: 'This draft action no longer has an execution handler.',
      };
    }

    // Claim the approval BEFORE running the handler. `work-item-approve` is the
    // server-side gate: it enforces the approver floor via
    // requireOperatorAccess(nonprofit_id, user.id, 'approver') and appends a
    // phil_governance_events row. Previously the handler ran first and the
    // approve call came after with its error unchecked, so a member below the
    // floor still landed the write, the item stayed pending_approval, and the
    // UI reported success. The gate has to precede the side effect to be a gate.
    const approval = await intelligenceApi.approveWorkItem({
      workItemId,
      approverId: auditContext.userId || null,
      resolutionNote: 'Approved from the memory console.',
      expectedEntityVersion: workItem.entity_version || null,
      // What the deciding screen reflected (the org clock,
      // docs/engineering/ADR_ORG_CLOCK.md); the server records it beside the decision.
      observedClock: auditContext.observedClock ?? null,
    });

    if (approval.error) {
      emitAssistantActionAuditEntry({
        nonprofitId,
        auditContext: workItemAuditContext,
        assistantKey: workItem.assistant_key,
        actionName: `${actionName}-approval-denied`,
        actionLabel: approval.error.message,
        payload,
        result: { success: false, message: approval.error.message },
        reversible: false,
      });
      return {
        success: false,
        data: null,
        message: 'You do not have permission to approve this action.',
        executedActionName: typeof actionName === 'string' ? actionName : undefined,
      };
    }

    const result = await handler({ ...payload, executeImmediately: true }, nonprofitId);
    const withMeta: AssistantActionResult = {
      ...result,
      executedActionName: typeof actionName === 'string' ? actionName : undefined,
    };

    if (!result.success) {
      // The item stays `approved` and un-executed: the decision stands, the work
      // did not land. The browser path cannot re-run it: the approve claim
      // only matches a pending row, so a second run never doubles the side effect.
      emitAssistantActionAuditEntry({
        nonprofitId,
        auditContext: workItemAuditContext,
        assistantKey: workItem.assistant_key,
        actionName: `${actionName}-execute-failed`,
        actionLabel: result.message,
        payload,
        result: buildAssistantActionAuditResult(actionName, result),
        reversible: false,
      });
      return withMeta;
    }

    // Record the outcome. The approve call above bumped entity_version, so the
    // stale pre-approval version would fail the optimistic-concurrency check.
    await intelligenceApi.approveWorkItem({
      workItemId,
      approverId: auditContext.userId || null,
      resolutionNote: 'Approved and executed from the memory console.',
      expectedEntityVersion: approval.data?.entity_version ?? null,
      executedResult: {
        data: result.data,
        message: result.message,
      },
    });

    emitAssistantActionAuditEntry({
      nonprofitId,
      auditContext: workItemAuditContext,
      assistantKey: workItem.assistant_key,
      actionName,
      actionLabel: result.message,
      payload,
      result: {
        ...buildAssistantActionAuditResult(actionName, result),
        workItemId,
      },
      reversible: true,
    });

    return withMeta;
  },

  rejectWorkItem: async (
    workItemId: string,
    noteOrOptions:
      | string
      | {
          note?: string | null;
          expectedEntityVersion?: number | null;
        } = 'Rejected from the memory console',
  ) =>
    intelligenceApi.rejectWorkItem({
      workItemId,
      resolutionNote:
        typeof noteOrOptions === 'string'
          ? noteOrOptions
          : noteOrOptions?.note || 'Rejected from the memory console',
      expectedEntityVersion:
        typeof noteOrOptions === 'string' ? null : noteOrOptions?.expectedEntityVersion || null,
    }),
};

export default assistantActions;
