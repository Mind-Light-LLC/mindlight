import {
  appendGovernanceEvent,
  getEffectiveOperatorRole,
  loadVisibleMemoryEntries,
  requireOperatorAccess,
} from '../philEnterprise.ts';
import { getAuthenticatedActor, getAuthenticatedUserOnly } from '../philApiSession.ts';
import {
  MEMORY_DOCUMENT_SELECT_COLUMNS,
  buildMemoryDocumentFromEntries,
  enforceEntityVersion,
  normalizeDocumentContent,
  safeArray,
} from './memory.ts';

export const memoryDocumentActions = {
  'memory-document-get': async (body: Record<string, any>, req: Request) => {
    const nonprofitId = body.nonprofitId as string | undefined;
    if (!nonprofitId) throw new Error('nonprofitId is required');

    const { requestSupabase } = await getAuthenticatedActor(req, nonprofitId, 'viewer');
    const scope = (body.scope as string | undefined) || 'nonprofit';
    const visibility = (body.visibility as string | undefined) || 'team';

    const existing = await requestSupabase
      .from('phil_memory_documents')
      .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .eq('scope', scope)
      .eq('visibility', visibility)
      .eq('status', 'active')
      .maybeSingle();

    if (existing.error) throw existing.error;
    if (existing.data) return existing.data;

    const entries = await loadVisibleMemoryEntries(requestSupabase, {
      nonprofitId,
      status: 'approved',
      limit: 40,
    });
    if (entries.error) throw entries.error;

    const compiled = buildMemoryDocumentFromEntries(
      ((entries.data || []) as Array<Record<string, any>>).filter(
        (entry) => entry.visibility === visibility || visibility === 'team',
      ),
    );

    return {
      id: null,
      nonprofit_id: nonprofitId,
      title: 'What Mind Light knows about us',
      scope,
      visibility,
      status: 'draft',
      content: compiled.content,
      structured_sections: compiled.structuredSections,
      compiled_from_entry_ids: compiled.entryIds,
      last_compiled_at: null,
      last_edited_by: null,
      approved_by: null,
      content_bytes: 0,
      created_at: null,
      updated_at: null,
      entity_version: null,
    };
  },

  'memory-document-save': async (body: Record<string, any>, req: Request) => {
    const payload = body.payload || {};
    const nonprofitId = (payload.nonprofit_id as string) || body.nonprofitId;
    if (!nonprofitId) throw new Error('nonprofitId is required');
    const content = normalizeDocumentContent(payload.content);
    if (!content) throw new Error('Memory document content is required');

    const { requestSupabase, serviceSupabase, user } = await getAuthenticatedUserOnly(req);
    const membership = await requireOperatorAccess(nonprofitId, user.id, 'approver');
    const scope = (payload.scope as string | undefined) || 'nonprofit';
    const visibility = (payload.visibility as string | undefined) || 'team';

    const existing = await requestSupabase
      .from('phil_memory_documents')
      .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .eq('scope', scope)
      .eq('visibility', visibility)
      .eq('status', 'active')
      .maybeSingle();
    if (existing.error) throw existing.error;
    enforceEntityVersion(
      (existing.data as Record<string, any> | null) || null,
      body.expectedEntityVersion ?? payload.expectedEntityVersion,
    );

    const structuredSections =
      payload.structured_sections && typeof payload.structured_sections === 'object'
        ? payload.structured_sections
        : existing.data?.structured_sections || {};
    const compiledFromEntryIds = safeArray(
      payload.compiled_from_entry_ids || existing.data?.compiled_from_entry_ids,
    );
    const savePayload = {
      nonprofit_id: nonprofitId,
      title: (payload.title as string | undefined) || 'What Mind Light knows about us',
      scope,
      visibility,
      status: 'active',
      content,
      structured_sections: structuredSections,
      compiled_from_entry_ids: compiledFromEntryIds,
      last_edited_by: user.id,
      approved_by: user.id,
    };

    const saved = existing.data?.id
      ? await serviceSupabase
          .from('phil_memory_documents')
          .update(savePayload)
          .eq('id', existing.data.id)
          .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
          .single()
      : await serviceSupabase
          .from('phil_memory_documents')
          .insert(savePayload)
          .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
          .single();

    if (saved.error) {
      const msg = String(saved.error.message || '');
      if (
        msg.includes('memory_quota_exceeded') ||
        (saved.error as { code?: string }).code === '23514'
      ) {
        throw new Error(
          'Phil memory storage for this workspace is full. Free space by forgetting old memories or upgrade your plan.',
        );
      }
      throw saved.error;
    }

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: nonprofitId,
      assistant_key: 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'memory_document_save',
      target_type: 'phil_memory_documents',
      target_id: (saved.data as { id: string }).id,
      runtime_version: body.runtimeVersion || null,
      payload: {
        previousEntityVersion: existing.data?.entity_version || null,
        nextEntityVersion: (saved.data as { entity_version?: number }).entity_version || null,
      },
    });

    return saved.data;
  },

  'memory-document-compile-from-entries': async (body: Record<string, any>, req: Request) => {
    const nonprofitId = body.nonprofitId as string | undefined;
    if (!nonprofitId) throw new Error('nonprofitId is required');

    const { requestSupabase, serviceSupabase, user } = await getAuthenticatedUserOnly(req);
    const membership = await requireOperatorAccess(nonprofitId, user.id, 'approver');
    const scope = (body.scope as string | undefined) || 'nonprofit';
    const visibility = (body.visibility as string | undefined) || 'team';

    const entries = await loadVisibleMemoryEntries(requestSupabase, {
      nonprofitId,
      status: 'approved',
      limit: 80,
    });
    if (entries.error) throw entries.error;
    const compiled = buildMemoryDocumentFromEntries(entries.data || []);

    const existing = await requestSupabase
      .from('phil_memory_documents')
      .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .eq('scope', scope)
      .eq('visibility', visibility)
      .eq('status', 'active')
      .maybeSingle();
    if (existing.error) throw existing.error;

    const savePayload = {
      nonprofit_id: nonprofitId,
      title: 'What Mind Light knows about us',
      scope,
      visibility,
      status: 'active',
      content: compiled.content,
      structured_sections: compiled.structuredSections,
      compiled_from_entry_ids: compiled.entryIds,
      last_compiled_at: new Date().toISOString(),
      last_edited_by: user.id,
      approved_by: user.id,
    };

    const saved = existing.data?.id
      ? await serviceSupabase
          .from('phil_memory_documents')
          .update(savePayload)
          .eq('id', existing.data.id)
          .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
          .single()
      : await serviceSupabase
          .from('phil_memory_documents')
          .insert(savePayload)
          .select(MEMORY_DOCUMENT_SELECT_COLUMNS)
          .single();
    if (saved.error) throw saved.error;

    await appendGovernanceEvent(serviceSupabase, {
      nonprofit_id: nonprofitId,
      assistant_key: 'phil',
      actor_id: user.id,
      actor_team_member_id: (membership as { id: string }).id,
      actor_role: getEffectiveOperatorRole(membership),
      action_name: 'memory_document_compile',
      target_type: 'phil_memory_documents',
      target_id: (saved.data as { id: string }).id,
      runtime_version: body.runtimeVersion || null,
      payload: {
        entryCount: compiled.entryIds.length,
      },
    });

    return saved.data;
  },
};
