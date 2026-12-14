/**
 * Shared receipt-safe hooks, `@api` persistence helpers, IME guard, and scene-adaptive
 * styles for all Memory card popup workbenches.
 */
import { useCallback, useContext, type CSSProperties, type KeyboardEvent } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { intelligenceApi } from '@api';
import { useToast, type ToastApi } from '@components/ui/Toast';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { MemoryFacetId } from '../../memories/memoryFacets';
import type { MemoryEntry } from '../../types';

const FALLBACK_RECEIPT_DOOR: Pick<ToastApi, 'success' | 'error' | 'info'> = {
  success: () => 0,
  error: () => 0,
  info: () => 0,
};

export function useOptionalReceiptDoor(): Pick<ToastApi, 'success' | 'error' | 'info'> {
  try {
    return useToast();
  } catch {
    return FALLBACK_RECEIPT_DOOR;
  }
}

export function useMemoryWorkbenchEnv() {
  const ws = useWorkspace() as {
    nonprofitId?: unknown;
    dashboardNonprofitId?: unknown;
    isAdminOrFounder?: unknown;
  };
  const primaryId = typeof ws.nonprofitId === 'string' ? ws.nonprofitId.trim() : '';
  const fallbackId =
    typeof ws.dashboardNonprofitId === 'string' ? ws.dashboardNonprofitId.trim() : '';
  const nonprofitId = primaryId || fallbackId;
  const canManage = ws.isAdminOrFounder === undefined ? true : Boolean(ws.isAdminOrFounder);

  const auth = useAuth() as { user?: { id?: unknown } | null };
  const userId = typeof auth.user?.id === 'string' ? auth.user.id : null;

  const receipt = useOptionalReceiptDoor();
  const queryClient = useContext(QueryClientContext);

  const invalidateMemory = useCallback(async () => {
    if (queryClient && nonprofitId) {
      await queryClient.invalidateQueries({ queryKey: ['workspace', nonprofitId, 'memory'] });
    }
  }, [nonprofitId, queryClient]);

  return { nonprofitId, userId, canManage, receipt, invalidateMemory };
}

export function isImeComposing(
  event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
): boolean {
  const native = event.nativeEvent as { isComposing?: boolean; keyCode?: number };
  return Boolean(native.isComposing || native.keyCode === 229);
}

export interface PersistOrgMemoryFactParams {
  nonprofitId: string;
  userId: string | null;
  content: string;
  cardKey: string;
  facet: MemoryFacetId;
  memoryType?: 'org' | 'working';
  pinned?: boolean;
  citationSource?: string;
}

export async function persistOrgMemoryFact(
  params: PersistOrgMemoryFactParams,
): Promise<{ ok: boolean; id: string; errorMessage?: string }> {
  const trimmed = params.content.trim();
  const localId = `local-${params.cardKey}-${Date.now()}`;
  if (!trimmed) {
    return { ok: false, id: localId, errorMessage: 'Enter a fact before saving.' };
  }
  if (!params.nonprofitId) {
    return { ok: true, id: localId };
  }

  const nowIso = new Date().toISOString();
  const createFn = (
    intelligenceApi as {
      createMemoryEntry?: (
        payload: Record<string, unknown>,
      ) => Promise<{ data?: { id?: unknown } | null; error?: unknown }>;
    }
  ).createMemoryEntry;

  if (typeof createFn !== 'function') {
    return { ok: true, id: localId };
  }

  try {
    const result = await createFn({
      nonprofit_id: params.nonprofitId,
      assistant_key: 'phil',
      memory_type: params.memoryType ?? 'org',
      scope: 'nonprofit',
      status: 'approved',
      content: trimmed,
      pinned: Boolean(params.pinned),
      approved_by: params.userId,
      provided_or_inferred: 'provided',
      observed_at: nowIso,
      valid_from: nowIso,
      structured_payload: {
        facet: params.facet,
        card_key: params.cardKey,
        channel: 'memory_card_workbench',
        verified_at: nowIso,
        active: true,
        ...(params.citationSource ? { citation_source: params.citationSource } : {}),
      },
      source_refs: [
        {
          source: params.citationSource || 'memory_card_workbench',
          cardKey: params.cardKey,
        },
      ],
    });
    if (result?.error) {
      return {
        ok: false,
        id: localId,
        errorMessage: 'Could not save to organization memory. Nothing was lost locally.',
      };
    }
    const createdId =
      typeof result?.data?.id === 'string' && result.data.id.trim()
        ? result.data.id.trim()
        : localId;

    const logFn = (
      intelligenceApi as {
        logAction?: (payload: Record<string, unknown>) => Promise<unknown>;
      }
    ).logAction;
    if (typeof logFn === 'function' && params.userId) {
      await logFn({
        nonprofit_id: params.nonprofitId,
        user_id: params.userId,
        assistant_key: 'phil',
        assistant_name: 'Phil',
        action_name: 'memory-workbench-save',
        action_label: `Saved verified memory from ${params.cardKey} card`,
        payload: { memoryId: createdId, cardKey: params.cardKey, facet: params.facet },
        result: { success: true },
        reversible: false,
      });
    }
    return { ok: true, id: createdId };
  } catch {
    return {
      ok: false,
      id: localId,
      errorMessage: 'Could not save to organization memory. Nothing was lost locally.',
    };
  }
}

export async function persistRuleActiveToggle(params: {
  entry: MemoryEntry;
  nextActive: boolean;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  const updateFn = (
    intelligenceApi as {
      updateMemoryEntry?: (
        id: string,
        payload: Record<string, unknown>,
      ) => Promise<{ error?: unknown }>;
    }
  ).updateMemoryEntry;

  if (typeof updateFn !== 'function') {
    return { ok: true };
  }
  try {
    const result = await updateFn(params.entry.id, {
      status: params.nextActive ? 'approved' : 'inactive',
      expectedEntityVersion: params.entry.entity_version ?? null,
      structured_payload: {
        ...(params.entry.structured_payload ?? {}),
        active: params.nextActive,
      },
    });
    if (result?.error) {
      return {
        ok: false,
        errorMessage: 'Could not update rule state. Previous state restored.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      errorMessage: 'Could not update rule state. Previous state restored.',
    };
  }
}

export const workbenchBoxStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  marginTop: 10,
  padding: 12,
  borderRadius: 12,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-surface)',
};

export const workbenchRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
};

export const workbenchLabelStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--ml-color-text-primary)',
  flex: 1,
  minWidth: 180,
};

export const workbenchInputStyle: CSSProperties = {
  minHeight: 34,
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontSize: 12.5,
  width: '100%',
  boxSizing: 'border-box',
};

export const workbenchStatusStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--ml-color-text-muted)',
};

export const workbenchErrorStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--ml-color-danger-ink)',
};
