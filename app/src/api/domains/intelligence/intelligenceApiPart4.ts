import api from '@api/client';
import { invokePhilAction } from './philInvoke';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';
import { intelligenceApiMemoryMethods } from './intelligenceApiMemoryMethods';

export function intelligenceApiMethodsPart4(get: IntelligenceApiGetter) {
  return {
    ...intelligenceApiMemoryMethods(get),

    listWorkItems: async (nonprofitId: string, filters: Record<string, unknown> = {}) => {
      const result = await invokePhilAction('work-item-list', {
        nonprofitId,
        filters,
      });

      return {
        data: result.data?.items || [],
        error: result.error,
        nextCursor: result.data?.nextCursor || null,
      };
    },

    listAssistantRuns: async (nonprofitId: string, filters: Record<string, unknown> = {}) => {
      const result = await invokePhilAction('run-list', {
        nonprofitId,
        filters,
      });

      return {
        data: result.data?.runs || [],
        error: result.error,
        nextCursor: result.data?.nextCursor || null,
      };
    },

    getAssistantRun: async (id: string) => {
      const { data, error } = await api.supabase
        .from('phil_assistant_runs')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      return { data, error };
    },

    getWorkItemById: async (id: string) => {
      const result = await invokePhilAction('work-item-get', { id });
      return { data: result.data, error: result.error };
    },

    createWorkItem: async (payload: Record<string, unknown>) => {
      const result = await invokePhilAction('work-item-create', {
        nonprofitId: payload.nonprofit_id,
        runtimeVersion: payload.runtimeVersion || null,
        payload,
      });
      return { data: result.data, error: result.error };
    },

    updateWorkItem: async (id: string, payload: Record<string, unknown>) => {
      const result = await invokePhilAction('work-item-update', {
        id,
        runtimeVersion: payload.runtimeVersion || null,
        expectedEntityVersion:
          payload.expectedEntityVersion ?? payload.entityVersion ?? payload.entity_version ?? null,
        payload,
      });
      return { data: result.data, error: result.error };
    },

    /**
     * A person corrects the staged values of a pending proposal. The server
     * re-runs the staging validators and records who changed what; the item
     * stays pending under the same approver.
     */
    editWorkItemArgs: async ({
      workItemId,
      edits,
      expectedEntityVersion,
    }: {
      workItemId: string;
      edits: Record<string, string | number | boolean | null>;
      expectedEntityVersion: number | null;
    }) => {
      const result = await invokePhilAction('work-item-edit-args', {
        workItemId,
        edits,
        expectedEntityVersion,
      });
      return { data: result.data, error: result.error };
    },

    approveWorkItem: async ({
      workItemId,
      approverId,
      resolutionNote,
      executedResult,
      expectedEntityVersion,
      runtimeVersion,
      observedClock,
    }: {
      workItemId: string;
      approverId?: string | null;
      resolutionNote?: string | null;
      executedResult?: Record<string, unknown> | null;
      expectedEntityVersion?: number | null;
      runtimeVersion?: string | null;
      /** The org clock the deciding screen reflected (docs/engineering/ADR_ORG_CLOCK.md). */
      observedClock?: number | null;
    }) => {
      const result = await invokePhilAction('work-item-approve', {
        workItemId,
        approverId,
        resolutionNote,
        executedResult,
        expectedEntityVersion: expectedEntityVersion ?? null,
        runtimeVersion: runtimeVersion || null,
        // Sent only when the deciding screen knew its clock; an absent key is
        // "unknown", and the server records NULL for it.
        ...(typeof observedClock === 'number' ? { observedClock } : {}),
      });
      return { data: result.data, error: result.error };
    },

    rejectWorkItem: async ({
      workItemId,
      resolutionNote,
      expectedEntityVersion,
      runtimeVersion,
    }: {
      workItemId: string;
      resolutionNote?: string | null;
      expectedEntityVersion?: number | null;
      runtimeVersion?: string | null;
    }) => {
      const result = await invokePhilAction('work-item-reject', {
        workItemId,
        resolutionNote,
        expectedEntityVersion: expectedEntityVersion ?? null,
        runtimeVersion: runtimeVersion || null,
      });
      return { data: result.data, error: result.error };
    },

    // ── Audit Log ────────────────────────────────────────────────────────

    /**
     * Log an assistant action for the audit trail.
     */
    logAction: (params: Record<string, unknown>) => api.insert('assistant_action_log', params),

    /**
     * Retrieve action log entries for a nonprofit, optionally filtered.
     */
    listActionLog: (
      nonprofitId: string,
      { limit = 50, offset = 0, date }: { limit?: number; offset?: number; date?: string } = {},
    ) =>
      api.query('assistant_action_log', (q: any) => {
        let query = q
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);
        if (date) query = query.eq('session_date', date);
        return query;
      }),

    /**
     * Reverse an action (admin only).
     */
    reverseAction: (actionId: string, userId: string, note?: string) =>
      api.update('assistant_action_log', actionId, {
        reversed_at: new Date().toISOString(),
        reversed_by: userId,
        reversal_note: note || 'Reversed by admin',
      }),

    /**
     * Get the summarized action log view (grouped by date/user/assistant).
     */
    getActionSummary: (nonprofitId: string) =>
      api.query('assistant_action_summary', (q: any) =>
        q
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .order('session_date', { ascending: false })
          .limit(30),
      ),

    /**
     * Get agent usage metrics for a nonprofit.
     */
    getUsageMetrics: (nonprofitId: string) =>
      api.query('nonprofit_agent_usage', (q: any) =>
        q.select('*').eq('nonprofit_id', nonprofitId).maybeSingle(),
      ),

    /** PhilContextBundleV1 (same JSON as MCP / external tools). */
    getPhilContextBundle: (params: {
      nonprofitId: string;
      conversationId?: string | null;
      assistantRunId?: string | null;
      sourceContext?: Record<string, unknown> | null;
      partnerDataSources?: string[];
      layers?: {
        workspace?: boolean;
        session?: boolean;
        modelContext?: boolean;
        product?: boolean;
      };
    }) => invokePhilAction('getContextBundle', params as Record<string, unknown>),

    createPhilApiKey: (params: { nonprofitId: string; name?: string; scopes?: string[] }) =>
      invokePhilAction('createPhilApiKey', {
        nonprofitId: params.nonprofitId,
        name: params.name,
        payload: { scopes: params.scopes },
      }),

    listPhilApiKeys: (nonprofitId: string) => invokePhilAction('listPhilApiKeys', { nonprofitId }),

    revokePhilApiKey: (params: { nonprofitId: string; keyId: string }) =>
      invokePhilAction('revokePhilApiKey', params as Record<string, unknown>),

    listPhilWebhookSubscriptions: (nonprofitId: string) =>
      invokePhilAction('listWebhookSubscriptions', { nonprofitId }),

    createPhilWebhookSubscription: (params: {
      nonprofitId: string;
      url: string;
      eventTypes?: string[];
    }) => invokePhilAction('createWebhookSubscription', params as Record<string, unknown>),

    deletePhilWebhookSubscription: (params: { nonprofitId: string; subscriptionId: string }) =>
      invokePhilAction('deleteWebhookSubscription', params as Record<string, unknown>),

    forgetMemoryEntry: async (
      id: string,
      opts?: { expectedEntityVersion?: number | string | null },
    ) =>
      invokePhilAction('memory-forget', {
        id,
        expectedEntityVersion: opts?.expectedEntityVersion ?? null,
      }),

    captureConversationTurnMemories: (params: {
      nonprofitId: string;
      conversationId?: string | null;
      lastUserMessage: string;
      lastAssistantMessage: string;
      assistantKey?: string | null;
    }) =>
      invokePhilAction('memory-capture-from-turn', {
        nonprofitId: params.nonprofitId,
        conversationId: params.conversationId ?? null,
        lastUserMessage: params.lastUserMessage,
        lastAssistantMessage: params.lastAssistantMessage,
        assistantKey: params.assistantKey ?? 'phil',
      }),

    listGovernanceEvents: (params: {
      nonprofitId: string;
      limit?: number;
      memoryWorkflowOnly?: boolean;
    }) =>
      invokePhilAction('governance-events-list', {
        nonprofitId: params.nonprofitId,
        limit: params.limit ?? 40,
        memoryWorkflowOnly: params.memoryWorkflowOnly ?? false,
      }),
  };
}
