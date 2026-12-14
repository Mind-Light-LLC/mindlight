/**
 * Governed memory writes of `philGovernanceActions` (`memory-promote`, `memory-update`),
 * moved out of philGovernanceActionHandlers.ts so every file sits well below the 400-line
 * modularity cap. That file spreads this map back in at the same position, so the key
 * order and every entry are unchanged.
 */
import {
  MEMORY_SELECT_COLUMNS,
  appendGovernanceEvent,
  getEffectiveOperatorRole,
  requireOperatorAccess,
} from '../philEnterprise.ts';
import { getAuthenticatedActor, getAuthenticatedUserOnly } from '../philApiSession.ts';
import {
  applyGovernedMemoryUpdate,
  buildMemoryInsertPayload,
  enforceEntityVersion,
  resolvePromotedExpiry,
} from './memory.ts';
import { gateFreshRuntime } from './runtimeFreshness.ts';

export const memoryWriteActions = {
  'memory-promote': async (body: Record<string, any>, req: Request) => {
    const payload = body.payload || {};
    const nonprofitId = (payload.nonprofit_id as string) || body.nonprofitId;
    if (!nonprofitId) throw new Error('nonprofitId is required');
    if (!payload.content) throw new Error('Memory content is required');

    const { requestSupabase, serviceSupabase, user, membership } = await getAuthenticatedActor(
      req,
      nonprofitId,
      'operator',
    );

    const freshRuntime = await gateFreshRuntime({
      supabase: requestSupabase,
      body,
      nonprofitId,
      profileId: user.id,
      assistantKey: typeof payload.assistant_key === 'string' ? payload.assistant_key : null,
      conversationId: typeof payload.conversation_id === 'string' ? payload.conversation_id : null,
    });
    if (freshRuntime instanceof Response) return freshRuntime;

    const insertPayload = await buildMemoryInsertPayload({
      payload: {
        ...payload,
        nonprofit_id: nonprofitId,
      },
      actorId: user.id,
      membership: membership as { id?: string },
      runtimeVersion: freshRuntime,
    });

    const inserted = await serviceSupabase
      .from('phil_memory_entries')
      .insert(insertPayload)
      .select(MEMORY_SELECT_COLUMNS)
      .single();
    if (inserted.error) {
      const msg = String(inserted.error.message || '');
      if (
        msg.includes('memory_quota_exceeded') ||
        (inserted.error as { code?: string }).code === '23514'
      ) {
        throw new Error(
          'Phil memory storage for this workspace is full. Free space by forgetting old memories or upgrade your plan.',
        );
      }
      throw inserted.error;
    }

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: nonprofitId,
      assistant_key: (insertPayload.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'memory_promote',
      target_type: 'phil_memory_entries',
      target_id: inserted.data.id,
      runtime_version: freshRuntime,
      payload: {
        requestedStatus: (payload.status as string) || 'candidate',
        actualStatus: (inserted.data as { status: string }).status,
      },
    });

    return inserted.data;
  },

  'memory-update': async (body: Record<string, any>, req: Request) => {
    const id = body.id || (body.payload as { id?: string })?.id;
    const payload = body.payload || {};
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
        (payload as { expectedEntityVersion?: string }).expectedEntityVersion,
    );

    const existingStructured =
      row.structured_payload &&
      typeof row.structured_payload === 'object' &&
      !Array.isArray(row.structured_payload)
        ? { ...(row.structured_payload as Record<string, unknown>) }
        : {};
    const payloadStructured = payload.structured_payload as Record<string, unknown> | undefined;
    const mergedStructured =
      payloadStructured !== undefined &&
      payloadStructured !== null &&
      typeof payloadStructured === 'object' &&
      !Array.isArray(payloadStructured)
        ? { ...existingStructured, ...payloadStructured }
        : row.structured_payload;

    const nextStatus = ((payload.status as string | undefined) ?? row.status) as string;
    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      content: (payload.content as string | undefined) ?? row.content,
      structured_payload: mergedStructured,
      confidence: (payload.confidence as number | undefined) ?? row.confidence,
      pinned: (payload.pinned as boolean | undefined) ?? row.pinned,
      supersedes_id: (payload.supersedes_id as string | null | undefined) ?? row.supersedes_id,
      expires_at: resolvePromotedExpiry(row, payload, nextStatus),
      visibility: (payload.visibility as string | undefined) ?? row.visibility,
      approved_by:
        nextStatus === 'approved' ? user.id : nextStatus === 'forgotten' ? null : row.approved_by,
    };

    const updated = await applyGovernedMemoryUpdate(serviceSupabase, id, updatePayload);
    if (updated.error) {
      const msg = String(updated.error.message || '');
      if (
        msg.includes('memory_quota_exceeded') ||
        (updated.error as { code?: string }).code === '23514'
      ) {
        throw new Error(
          'Phil memory storage for this workspace is full. Free space by forgetting old memories or upgrade your plan.',
        );
      }
      throw updated.error;
    }

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: row.nonprofit_id as string,
      assistant_key: (row.assistant_key as string) || 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'memory_update',
      target_type: 'phil_memory_entries',
      target_id: id,
      runtime_version: body.runtimeVersion || null,
      payload: {
        before: {
          status: row.status,
          entityVersion: row.entity_version,
          validTo: (row.valid_to as string | null) ?? null,
        },
        after: {
          status: (updated.data as { status: string }).status,
          entityVersion: (updated.data as { entity_version: number }).entity_version,
          validTo: (updated.data as { valid_to: string | null }).valid_to ?? null,
        },
      },
    });

    return updated.data;
  },
};
