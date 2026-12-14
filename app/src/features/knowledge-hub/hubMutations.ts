/**
 * Knowledge Hub mutations: memory update / correct / forget plus work item
 * approve / reject. Ported from the retired `philMemoryModalMutations.ts`.
 * Shared by the Memories tab and the Audit tab's Pending filter. All writes go
 * through the `@api` barrels (`intelligenceApi`, `assistantActions`); the server
 * enforces the approver role and entity-version optimistic concurrency.
 */
import { intelligenceApi, assistantActions } from '@api';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { trackEvent } from '@lib/monitoring';
import type { MemoryEntry, TeamMember, WorkItem } from './types';

function resolveCreatedProgramId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const root = data as Record<string, unknown>;

  const nested = root.program;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const pid = (nested as { id?: unknown }).id;
    if (typeof pid === 'string' && /^[a-f0-9-]{20,}$/i.test(pid.trim())) return pid.trim();
  }

  const top = typeof root.id === 'string' ? root.id.trim() : null;
  if (!top || !/^[a-f0-9-]{20,}$/i.test(top)) return null;

  const programHints = [
    'kpis',
    'workspace_config',
    'beneficiaries_served',
    'category',
    'start_date',
  ].some((k) => k in root);
  if (programHints) return top;
  if (
    typeof root.name === 'string' &&
    root.name.trim().length > 0 &&
    typeof root.status === 'string'
  ) {
    return top;
  }

  return null;
}

export async function hubUpdateMemoryEntry(params: {
  id: string;
  payload: Record<string, unknown>;
  entries: MemoryEntry[];
  nonprofitId: string | undefined;
  currentUserId: string | null;
  currentMember: TeamMember | null;
  reload: () => Promise<void>;
}) {
  const { id, payload, entries, nonprofitId, currentUserId, currentMember, reload } = params;
  const existingEntry = entries.find((entry) => entry.id === id);
  const result = await intelligenceApi.updateMemoryEntry(id, {
    ...payload,
    expectedEntityVersion: existingEntry?.entity_version || null,
  });
  if (!result.error && currentUserId && nonprofitId) {
    await intelligenceApi.logAction({
      nonprofit_id: nonprofitId,
      user_id: currentUserId,
      user_name: currentMember?.full_name || currentMember?.profiles?.full_name || null,
      assistant_key: 'phil',
      assistant_name: 'Phil',
      action_name: 'memory-update',
      action_label: 'Updated memory state from the Knowledge Hub',
      payload: { memoryId: id, changes: payload },
      result: { success: true },
      reversible: false,
    });
  }
  await reload();
}

export async function hubForgetMemory(params: {
  id: string;
  entries: MemoryEntry[];
  reload: () => Promise<void>;
}) {
  const { id, entries, reload } = params;
  const existingEntry = entries.find((entry) => entry.id === id);
  await intelligenceApi.forgetMemoryEntry(id, {
    expectedEntityVersion: existingEntry?.entity_version ?? null,
  });
  await reload();
}

export async function hubApproveWorkItem(params: {
  workItemId: string;
  currentUserId: string | null;
  nonprofitId: string | undefined;
  reload: () => Promise<void>;
}) {
  const { workItemId, currentUserId, nonprofitId, reload } = params;
  const before = await intelligenceApi.getWorkItemById(workItemId);
  const draftPayload = before.data?.draft_action?.payload as Record<string, unknown> | undefined;
  const isWebsiteImportDraft =
    draftPayload &&
    typeof draftPayload === 'object' &&
    draftPayload.websiteImport &&
    typeof draftPayload.websiteImport === 'object';
  const result = await assistantActions.executeWorkItem(workItemId, { userId: currentUserId });
  if (result.success && result.executedActionName === 'program-create') {
    const pid = resolveCreatedProgramId(result.data);
    trackEvent('program_creation_draft_approved', {
      nonprofit_id: nonprofitId,
      program_id: pid,
      pathway: 'work_item',
    });
    if (pid) {
      trackEvent('program_workspace_created', { nonprofit_id: nonprofitId, program_id: pid });
      dispatchDashboardTabNavigation('programs:directory', 'Open Programs');
      if (isWebsiteImportDraft) {
        try {
          sessionStorage.setItem(
            'mindlight_program_followup_hints',
            JSON.stringify({ programId: pid, ts: Date.now(), kind: 'website_import' }),
          );
        } catch {
          /* ignore */
        }
      }
    }
  }
  await reload();
}

export async function hubRejectWorkItem(params: {
  workItemId: string;
  workItems: WorkItem[];
  nonprofitId: string | undefined;
  currentUserId: string | null;
  currentMember: TeamMember | null;
  reload: () => Promise<void>;
}) {
  const { workItemId, workItems, nonprofitId, currentUserId, currentMember, reload } = params;
  const existingWorkItem = workItems.find((item) => item.id === workItemId);
  const result = await assistantActions.rejectWorkItem(workItemId, {
    expectedEntityVersion: existingWorkItem?.entity_version || null,
  });
  const failed = result && typeof result === 'object' && 'error' in result && Boolean(result.error);
  if (!failed && currentUserId && nonprofitId) {
    await intelligenceApi.logAction({
      nonprofit_id: nonprofitId,
      user_id: currentUserId,
      user_name: currentMember?.full_name || currentMember?.profiles?.full_name || null,
      assistant_key: 'phil',
      assistant_name: 'Phil',
      action_name: 'work-item-reject',
      action_label: 'Rejected assistant draft action from the Knowledge Hub',
      payload: { workItemId },
      result: { success: true },
      reversible: false,
    });
  }
  await reload();
}

export async function hubSaveMemoryCorrection(params: {
  entry: MemoryEntry;
  nextContent: string;
  nonprofitId: string | undefined;
  currentUserId: string | null;
  currentMember: TeamMember | null;
  canManage: boolean;
  reload: () => Promise<void>;
  resetEditing: () => void;
}) {
  const {
    entry,
    nextContent,
    nonprofitId,
    currentUserId,
    currentMember,
    canManage,
    reload,
    resetEditing,
  } = params;

  const actorName = currentMember?.full_name || currentMember?.profiles?.full_name || null;
  const nowIso = new Date().toISOString();

  const replacement = await intelligenceApi.createMemoryEntry({
    nonprofit_id: entry.nonprofit_id || nonprofitId,
    assistant_key: entry.assistant_key || null,
    conversation_id: entry.conversation_id || null,
    task_id: entry.task_id || null,
    memory_type: entry.memory_type,
    scope: entry.scope || 'assistant',
    status: canManage ? 'approved' : 'candidate',
    content: nextContent,
    structured_payload: {
      ...(entry.structured_payload || {}),
      corrected_from_memory_id: entry.id,
      corrected_at: nowIso,
      corrected_by: currentUserId,
      updated_by: currentUserId,
      ...(actorName ? { updated_by_name: actorName } : {}),
      channel: 'workspace',
    },
    confidence: entry.confidence || 0.8,
    pinned: entry.pinned || false,
    source_refs: [
      ...(entry.source_refs || []),
      { source: 'memory_console_correction', memoryId: entry.id },
    ],
    approved_by: canManage ? currentUserId : null,
    supersedes_id: entry.id,
    expires_at: entry.expires_at || null,
  });

  if (!replacement.error && nonprofitId) {
    await intelligenceApi.updateMemoryEntry(entry.id, {
      status: 'superseded',
      expectedEntityVersion: entry.entity_version || null,
    });
    if (currentUserId) {
      await intelligenceApi.logAction({
        nonprofit_id: nonprofitId,
        user_id: currentUserId,
        user_name: currentMember?.full_name || currentMember?.profiles?.full_name || null,
        assistant_key: entry.assistant_key || 'phil',
        assistant_name: 'Phil',
        action_name: 'memory-correct',
        action_label: 'Corrected and superseded a memory entry',
        payload: {
          originalMemoryId: entry.id,
          replacementMemoryId: replacement.data?.id || null,
        },
        result: { success: true, content: nextContent },
        reversible: false,
      });
    }
  }

  resetEditing();
  await reload();
}
