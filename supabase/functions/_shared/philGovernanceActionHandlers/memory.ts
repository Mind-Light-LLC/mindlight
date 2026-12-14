import { MEMORY_SELECT_COLUMNS, hasOperatorRole } from '../philEnterprise.ts';
import { sha256Hex } from '../auditLogWrite.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

export const MEMORY_DOCUMENT_SELECT_COLUMNS =
  'id, nonprofit_id, title, scope, visibility, status, content, structured_sections, compiled_from_entry_ids, last_compiled_at, last_edited_by, approved_by, content_bytes, created_at, updated_at, entity_version';

export const safeArray = <T>(value: T[] | null | undefined) => (Array.isArray(value) ? value : []);

/** Clamp a write-time importance into the 1..10 CHECK band; null when absent/invalid. */
const clampImportance = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(10, Math.max(1, Math.round(value)));
};

/** A voyage embedding passthrough: a finite-number vector or null (never partial). */
const safeEmbedding = (value: unknown): number[] | null => {
  if (!Array.isArray(value) || value.length === 0) return null;
  return value.every((v) => typeof v === 'number' && Number.isFinite(v))
    ? (value as number[])
    : null;
};

const normalizeEntityVersion = (value: number | string | null | undefined) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/**
 * The `expires_at` a memory-update writes. A non-null payload value always wins
 * (a null one keeps the stored value, the `??` behavior this replaced).
 * Otherwise a row LEAVING `candidate` drops its expiry: a candidate's expiry is
 * its review deadline (turn capture sets now + 14 days), and a reviewed row must
 * not be forgotten by the expiry sweep for having once been unreviewed. Every
 * other transition keeps the stored value.
 */
export const resolvePromotedExpiry = (
  row: Record<string, unknown>,
  payload: Record<string, unknown>,
  nextStatus: string,
): unknown => {
  if (payload.expires_at !== undefined && payload.expires_at !== null) return payload.expires_at;
  if (row.status === 'candidate' && nextStatus !== 'candidate') return null;
  return row.expires_at;
};

/**
 * Decide whether a memory was provided by the org (a human stated/corrected it)
 * or inferred by Phil (derived from a 990, website, or other source). Honest
 * default: `null` ("on file") when the signal is ambiguous, rather than claiming
 * one or the other. Surfaced in the memory console as the provenance badge.
 */
const resolveProvidedOrInferred = (
  payload: Record<string, any>,
  structured: Record<string, any>,
): 'provided' | 'inferred' | null => {
  const explicit = String(payload.provided_or_inferred || '').toLowerCase();
  if (explicit === 'provided' || explicit === 'inferred') return explicit;
  const sourceClass = String(structured?.source_class || '').toLowerCase();
  const sourceRefs = safeArray(payload.source_refs)
    .map((ref) => String((ref as { source?: string })?.source || '').toLowerCase())
    .join(' ');
  const hay = `${sourceClass} ${sourceRefs}`;
  if (/user|stated|manual|console|correction|human|self[_ ]?reported/.test(hay)) return 'provided';
  if (/phil|derived|inferred|consolidat|extract|auto|website|990|irs|scout|import|public/.test(hay))
    return 'inferred';
  return null;
};

export const buildMemoryInsertPayload = async ({
  payload = {},
  actorId,
  membership,
  runtimeVersion,
}: {
  payload?: Record<string, any>;
  actorId: string;
  membership: any;
  runtimeVersion?: string | null;
}) => {
  const requestedStatus = payload.status || 'candidate';
  const canApprove = hasOperatorRole(membership, 'approver');
  const nextStatus =
    requestedStatus === 'approved' || requestedStatus === 'active'
      ? canApprove
        ? requestedStatus
        : 'candidate'
      : requestedStatus;

  const nextStructuredPayload = {
    ...(payload.structured_payload || {}),
    source_class:
      payload.structured_payload?.source_class || payload.source_class || 'operator_action',
    source_object_ids: {
      ...(payload.structured_payload?.source_object_ids || {}),
      ...(payload.source_object_ids || {}),
      conversation_id:
        payload.conversation_id ||
        payload.structured_payload?.source_object_ids?.conversation_id ||
        null,
      task_id: payload.task_id || payload.structured_payload?.source_object_ids?.task_id || null,
      message_id:
        payload.message_id || payload.structured_payload?.source_object_ids?.message_id || null,
      tool_run_id:
        payload.tool_run_id || payload.structured_payload?.source_object_ids?.tool_run_id || null,
    },
    promotion_reason:
      payload.structured_payload?.promotion_reason ||
      payload.promotion_reason ||
      'Memory promoted through governed operator action.',
    confidence: payload.structured_payload?.confidence ?? payload.confidence ?? 0.75,
    approval_state: nextStatus === 'approved' ? 'approved' : 'candidate',
    supersession_chain: payload.structured_payload?.supersession_chain || [],
    last_governed_runtime_version: runtimeVersion || null,
    last_governed_actor_id: actorId,
  };

  const nowIso = new Date().toISOString();
  const contentHash = payload.content ? await sha256Hex(String(payload.content)) : null;
  const providedOrInferred = resolveProvidedOrInferred(payload, nextStructuredPayload);

  // Scored-recall signals (activate-phil-org-memory-runtime story 1): importance,
  // embedding, and its model id pass through ONLY when the writer provided them, so
  // existing callers keep sending byte-identical inserts (deploy-order tolerant).
  const importance = clampImportance(payload.importance);
  const embedding = safeEmbedding(payload.embedding);
  const embeddingModel =
    typeof payload.embedding_model === 'string' && payload.embedding_model.trim().length > 0
      ? payload.embedding_model.trim()
      : null;

  return {
    ...(importance !== null ? { importance } : {}),
    // pgvector accepts a JSON-array string literal via PostgREST (writer.ts posture).
    ...(embedding !== null
      ? { embedding: JSON.stringify(embedding), embedding_model: embeddingModel }
      : {}),
    nonprofit_id: payload.nonprofit_id,
    assistant_key: payload.assistant_key || null,
    conversation_id: payload.conversation_id || null,
    task_id: payload.task_id || null,
    profile_id: payload.profile_id || actorId,
    team_member_id: payload.team_member_id || membership.id || null,
    memory_type: payload.memory_type || 'semantic',
    scope: payload.scope || 'assistant',
    status: nextStatus,
    content: payload.content,
    structured_payload: nextStructuredPayload,
    confidence: payload.confidence ?? 0.75,
    pinned: Boolean(payload.pinned),
    source_refs: safeArray(payload.source_refs),
    approved_by: nextStatus === 'approved' ? actorId : null,
    supersedes_id: payload.supersedes_id || null,
    expires_at: payload.expires_at || null,
    visibility: payload.visibility || 'team',
    domain_tags: safeArray(payload.domain_tags),
    source_asset_id: payload.source_asset_id || null,
    provided_or_inferred: providedOrInferred,
    observed_at: payload.observed_at || nowIso,
    valid_from: payload.valid_from || payload.observed_at || nowIso,
    recorded_at: payload.recorded_at || nowIso,
    content_hash: contentHash,
  };
};

export const enforceEntityVersion = (
  record: Record<string, any> | null | undefined,
  expectedEntityVersion?: number | string | null,
) => {
  const expected = normalizeEntityVersion(expectedEntityVersion);
  if (expected === null) return;

  const current = normalizeEntityVersion(record?.entity_version);
  if (current !== null && expected !== current) {
    throw new Error('This record changed since you loaded it. Refresh and try again.');
  }
};

export const normalizeText = (value: string | null | undefined) =>
  (value || '').toString().trim().replace(/\s+/g, ' ');

/**
 * The guarded bi-temporal close, as an UNAWAITED query builder (migration
 * 20260618003637: "Superseding closes this"; invalidate-don't-delete). `valid_to`
 * closes in the SAME update as the status flip, guarded on `valid_to IS NULL` so a
 * row that already carries a close keeps its original timestamp (never
 * re-stamped), mirroring the capture-time path
 * (philMemoryConflict.applyCaptureSupersession). `extra` lets a wider field update
 * (memory-update) ride the same guarded write; the close fields always win over
 * anything it carries.
 *
 * Returned unawaited ON PURPOSE so `applyGovernedMemoryUpdate` can chain
 * `.select().maybeSingle()` and inspect whether the guard matched. Callers that
 * do NOT need the row use `closeMemoryEntryValidity`, which awaits and THROWS on
 * error (memory-correct must never report a successful correction when the close
 * silently failed).
 */
export const closeMemoryEntryValidityQuery = (
  client: SupabaseClient,
  id: string,
  status: 'superseded' | 'forgotten',
  extra: Record<string, unknown> = {},
) =>
  client
    .from('phil_memory_entries')
    .update({ ...extra, status, valid_to: new Date().toISOString() })
    .eq('id', id)
    .is('valid_to', null);

/**
 * The awaiting close: runs `closeMemoryEntryValidityQuery` and propagates a DB
 * error by throwing, so a caller can never report success on a failed close.
 * Exported for Deno tests.
 */
export const closeMemoryEntryValidity = async (
  client: SupabaseClient,
  id: string,
  status: 'superseded' | 'forgotten',
  extra: Record<string, unknown> = {},
) => {
  const result = await closeMemoryEntryValidityQuery(client, id, status, extra);
  if (result.error) throw result.error;
};

/**
 * Forget with the bi-temporal close (smoke R4 posture: status='forgotten' AND
 * valid_to set together). When the row already carries a close (superseded
 * earlier), the guarded update matches nothing and the fallback still lands the
 * stronger 'forgotten' status without re-stamping the original close time.
 * Exported for Deno tests.
 */
export const forgetMemoryEntryRow = async (
  client: SupabaseClient,
  id: string,
): Promise<Record<string, unknown>> => {
  const closed = await client
    .from('phil_memory_entries')
    .update({ status: 'forgotten', valid_to: new Date().toISOString() })
    .eq('id', id)
    .is('valid_to', null)
    .select(MEMORY_SELECT_COLUMNS)
    .maybeSingle();
  if (closed.error) throw closed.error;
  if (closed.data) return closed.data as Record<string, unknown>;

  const statusOnly = await client
    .from('phil_memory_entries')
    .update({ status: 'forgotten' })
    .eq('id', id)
    .select(MEMORY_SELECT_COLUMNS)
    .single();
  if (statusOnly.error) throw statusOnly.error;
  return statusOnly.data as Record<string, unknown>;
};

/**
 * Governed memory-update write. A status passthrough that retires the row
 * ('superseded'/'forgotten') must close the bi-temporal window exactly like
 * the dedicated supersede/forget paths, so the whole field update rides ONE
 * guarded close (closeMemoryEntryValidity); on a row that already carries a
 * close, the fallback lands the fields without re-stamping valid_to. Flipping
 * a retired row back to an active status leaves valid_to closed: validity
 * does not reopen through this path (close-on-retire only).
 * Returns the supabase result so the caller keeps its error mapping.
 * Exported for Deno tests.
 */
export const applyGovernedMemoryUpdate = async (
  client: SupabaseClient,
  id: string,
  updatePayload: Record<string, unknown>,
) => {
  const retireStatus =
    updatePayload.status === 'superseded' || updatePayload.status === 'forgotten'
      ? (updatePayload.status as 'superseded' | 'forgotten')
      : null;

  if (retireStatus) {
    const closed = await closeMemoryEntryValidityQuery(client, id, retireStatus, updatePayload)
      .select(MEMORY_SELECT_COLUMNS)
      .maybeSingle();
    if (closed.error || closed.data) return closed;
  }

  return await client
    .from('phil_memory_entries')
    .update(updatePayload)
    .eq('id', id)
    .select(MEMORY_SELECT_COLUMNS)
    .single();
};

export const normalizeDocumentContent = (value: unknown) => {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, 120_000);
};

export const buildMemoryDocumentFromEntries = (entries: Array<Record<string, any>>) => {
  const lines = entries
    .map((entry) => normalizeDocumentContent(entry.content))
    .filter(Boolean)
    .map((content) => `- ${content}`);
  const body = lines.length
    ? lines.join('\n')
    : '- Add the mission, core programs, fundraising context, team preferences, and things Phil should not save.';
  return {
    content: [
      '# What Mind Light knows about us',
      '',
      'This is the canonical memory document for this workspace. Edit it when Mind Light has the wrong context or when the team wants Phil to rely on a clearer source of truth.',
      '',
      '## Known facts',
      '',
      body,
      '',
      '## Things not to save',
      '',
      '- Add anything Phil should keep out of durable memory.',
    ].join('\n'),
    structuredSections: {
      source: 'phil_memory_entries',
      sections: [
        {
          id: 'known_facts',
          title: 'Known facts',
          body,
        },
        {
          id: 'do_not_save',
          title: 'Things not to save',
          body: '- Add anything Phil should keep out of durable memory.',
        },
      ],
    },
    entryIds: entries.map((entry) => String(entry.id)).filter(Boolean),
  };
};
