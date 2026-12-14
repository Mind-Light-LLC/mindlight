import { getDataCensus } from '../dataCensus';
import { invokePhilAction } from './philInvoke';
import { buildMemoryBundle } from '@lib/intelligenceRuntime';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';

export function intelligenceApiMemoryMethods(get: IntelligenceApiGetter) {
  return {
    listMemoryEntries: async (nonprofitId: string, filters: Record<string, unknown> = {}) => {
      const result = await invokePhilAction('memory-list', {
        nonprofitId,
        filters,
      });

      return {
        data: result.data?.entries || [],
        error: result.error,
        nextCursor: result.data?.nextCursor || null,
      };
    },

    /**
     * Ask Edge (Claude Haiku) for a short title summarizing a new thread's first
     * turn. `data.title` is null when the model is unavailable or the output is
     * unusable; the caller falls back to a deterministic title.
     */
    generateConversationTitle: async (
      nonprofitId: string,
      firstMessage: string,
      assistantMessage?: string | null,
    ) => {
      const result = await invokePhilAction('generate-conversation-title', {
        nonprofitId,
        firstMessage,
        assistantMessage: assistantMessage ?? null,
      });
      const raw = result.data as { title?: unknown } | null | undefined;
      const title = typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : null;
      return { data: { title }, error: result.error };
    },

    getPhilMemoryQuotaStatus: async (nonprofitId: string) => {
      const result = await invokePhilAction('memory-quota-status', {
        nonprofitId,
      });
      const raw = result.data as Record<string, unknown> | null | undefined;
      if (result.error || !raw || typeof raw !== 'object') {
        return { data: null, error: result.error };
      }
      const breakdownRaw = raw.breakdown as Record<string, unknown> | undefined;
      return {
        data: {
          usageBytes: Number(raw.usage_bytes ?? 0),
          quotaBytes: Number(raw.quota_bytes ?? 0),
          remainingBytes: Number(raw.remaining_bytes ?? 0),
          percentUsed: Number(raw.percent_used ?? 0),
          breakdown: breakdownRaw
            ? {
                candidateBytes: Number(breakdownRaw.candidate_bytes ?? 0),
                activeBytes: Number(breakdownRaw.active_bytes ?? 0),
                approvedBytes: Number(breakdownRaw.approved_bytes ?? 0),
                documentBytes: Number(breakdownRaw.document_bytes ?? 0),
              }
            : undefined,
        },
        error: null,
      };
    },

    createMemoryEntry: async (payload: Record<string, unknown>) => {
      const result = await invokePhilAction('memory-promote', {
        nonprofitId: payload.nonprofit_id,
        runtimeVersion: payload.runtimeVersion || null,
        payload,
      });
      return { data: result.data, error: result.error };
    },

    updateMemoryEntry: async (id: string, payload: Record<string, unknown>) => {
      const result = await invokePhilAction('memory-update', {
        id,
        runtimeVersion: payload.runtimeVersion || null,
        expectedEntityVersion:
          payload.expectedEntityVersion ?? payload.entityVersion ?? payload.entity_version ?? null,
        payload,
      });
      return { data: result.data, error: result.error };
    },

    getMemoryDocument: async (
      nonprofitId: string,
      options: { scope?: string | null; visibility?: string | null } = {},
    ) => {
      const result = await invokePhilAction('memory-document-get', {
        nonprofitId,
        scope: options.scope || 'nonprofit',
        visibility: options.visibility || 'team',
      });
      return { data: result.data, error: result.error };
    },

    saveMemoryDocument: async (payload: Record<string, unknown>) => {
      const result = await invokePhilAction('memory-document-save', {
        nonprofitId: payload.nonprofit_id,
        runtimeVersion: payload.runtimeVersion || null,
        expectedEntityVersion:
          payload.expectedEntityVersion ?? payload.entityVersion ?? payload.entity_version ?? null,
        payload,
      });
      return { data: result.data, error: result.error };
    },

    compileMemoryDocumentFromEntries: async (
      nonprofitId: string,
      options: { scope?: string | null; visibility?: string | null } = {},
    ) => {
      const result = await invokePhilAction('memory-document-compile-from-entries', {
        nonprofitId,
        scope: options.scope || 'nonprofit',
        visibility: options.visibility || 'team',
      });
      return { data: result.data, error: result.error };
    },

    getMemoryBundle: async ({
      nonprofitId,
      assistantKey,
      taskId,
    }: {
      nonprofitId: string;
      assistantKey?: string | null;
      taskId?: string | null;
    }) => {
      const result = await get().listMemoryEntries(nonprofitId, { assistantKey });
      if (result.error) return { data: null, error: result.error };

      return {
        data: buildMemoryBundle({
          entries: result.data,
          assistantKey,
          taskId,
        }),
        error: null,
      };
    },

    getAssistantRuntime: async ({
      nonprofitId,
      assistantKey,
      taskId,
      capabilityKey,
      conversationId,
    }: {
      nonprofitId: string;
      assistantKey?: string | null;
      taskId?: string | null;
      capabilityKey?: string | null;
      conversationId?: string | null;
    }) => {
      const [runtimeResult, dataCensusResult] = await Promise.all([
        invokePhilAction('runtime', {
          nonprofitId,
          assistantKey,
          taskId,
          capabilityKey,
          conversationId,
        }),
        getDataCensus(nonprofitId).catch(() => null),
      ]);

      return {
        data: runtimeResult.data
          ? {
              ...runtimeResult.data,
              dataCensus: dataCensusResult || null,
            }
          : null,
        error: runtimeResult.error,
      };
    },
  };
}
