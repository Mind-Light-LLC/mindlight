/**
 * Governed memory correction and retirement actions of `philGovernanceActions`
 * (`memory-correct`, `memory-forget`), extracted from philGovernanceActionHandlers.ts so
 * every file sits well below the 400-line modularity cap. That file spreads this map back
 * in at the same position, preserving the original key order and behavior.
 */
import {
  MEMORY_SELECT_COLUMNS,
  appendGovernanceEvent,
  getEffectiveOperatorRole,
  requireOperatorAccess,
} from '../philEnterprise.ts';
import { getAuthenticatedUserOnly } from '../philApiSession.ts';
import {
  buildMemoryInsertPayload,
  closeMemoryEntryValidity,
  enforceEntityVersion,
  forgetMemoryEntryRow,
  normalizeText,
} from './memory.ts';
import { gateFreshRuntime } from './runtimeFreshness.ts';

export const memoryCorrectionActions = {
  'memory-correct': async (body: Record<string, any>, req: Request) => {
    const id = body.id || (body.payload as { id?: string })?.id;
    const payload = body.payload || {};
    const replacementContent = normalizeText(
      (payload.content as string) ||
        (payload as { replacementContent?: string }).replacementContent ||
        (payload as { correctedContent?: string }).correctedContent,
    );
    if (!id || !replacementContent) {
      throw new Error('Memory entry id and corrected content are required');
    }

    const { requestSupabase, serviceSupabase, user } = await getAuthenticatedUserOnly(req);
    const existing = await requestSupabase
      .from('phil_memory_entries')
      .select(MEMORY_SELECT_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (existing.error || !existing.data) {
      throw existing.error || new Error('Memory entry not found.');
    }

    const row = existing.data as Record<string, unknown>;
    const membership = await requireOperatorAccess(row.nonprofit_id as string, user.id, 'approver');
    enforceEntityVersion(
      row,
      body.expectedEntityVersion ??
        (payload as { expectedEntityVersion?: string }).expectedEntityVersion,
    );

    const freshRuntime = await gateFreshRuntime({
      supabase: requestSupabase,
      body,
      nonprofitId: row.nonprofit_id as string,
      profileId: user.id,
      assistantKey: (row.assistant_key as string) || null,
      taskId: (row.task_id as string) || null,
      conversationId: (row.conversation_id as string) || null,
    });
    if (freshRuntime instanceof Response) return freshRuntime;

    const replacementPayload = await buildMemoryInsertPayload({
      payload: {
        ...row,
        id: undefined,
        content: replacementContent,
        status: 'approved',
        supersedes_id: row.id,
        approved_by: user.id,
        // A correction is a fresh, human-stated assertion: mark it provided and
        // let buildMemoryInsertPayload stamp new provenance times (do not inherit
        // the original row's observed/recorded/valid timestamps via the spread).
        provided_or_inferred: 'provided',
        observed_at: null,
        recorded_at: null,
        valid_from: null,
        valid_to: null,
        content_hash: null,
        structured_payload: {
          ...((row.structured_payload as Record<string, unknown>) || {}),
          corrected_from_memory_id: row.id,
          corrected_at: new Date().toISOString(),
          corrected_by: user.id,
        },
      },
      actorId: user.id,
      membership: membership as { id?: string },
      runtimeVersion: freshRuntime,
    });

    const inserted = await serviceSupabase
      .from('phil_memory_entries')
      .insert(replacementPayload)
      .select(MEMORY_SELECT_COLUMNS)
      .single();
    if (inserted.error) throw inserted.error;

    await closeMemoryEntryValidity(serviceSupabase, row.id as string, 'superseded');

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: row.nonprofit_id as string,
      assistant_key: (row.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'memory_correct',
      target_type: 'phil_memory_entries',
      target_id: (inserted.data as { id: string }).id,
      runtime_version: freshRuntime,
      payload: {
        correctedFrom: row.id,
        supersededOriginal: true,
      },
    });

    return inserted.data;
  },

  'memory-forget': async (body: Record<string, any>, req: Request) => {
    const id = body.id || (body.payload as { id?: string })?.id;
    if (!id) throw new Error('Memory entry id is required');

    const { requestSupabase, serviceSupabase, user } = await getAuthenticatedUserOnly(req);
    const existing = await requestSupabase
      .from('phil_memory_entries')
      .select(MEMORY_SELECT_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (existing.error || !existing.data) {
      throw existing.error || new Error('Memory entry not found.');
    }

    const row = existing.data as Record<string, unknown>;
    const membership = await requireOperatorAccess(row.nonprofit_id as string, user.id, 'approver');
    enforceEntityVersion(
      row,
      body.expectedEntityVersion ??
        (body.payload as { expectedEntityVersion?: string })?.expectedEntityVersion,
    );

    const freshRuntime = await gateFreshRuntime({
      supabase: requestSupabase,
      body,
      nonprofitId: row.nonprofit_id as string,
      profileId: user.id,
      assistantKey: (row.assistant_key as string) || null,
      taskId: (row.task_id as string) || null,
      conversationId: (row.conversation_id as string) || null,
    });
    if (freshRuntime instanceof Response) return freshRuntime;

    const forgottenRow = await forgetMemoryEntryRow(serviceSupabase, id);

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: row.nonprofit_id as string,
      assistant_key: (row.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'memory_forget',
      target_type: 'phil_memory_entries',
      target_id: id,
      runtime_version: freshRuntime,
      payload: {
        previousStatus: row.status,
        nextStatus: 'forgotten',
      },
    });

    return forgottenRow;
  },
};
