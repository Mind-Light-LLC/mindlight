import api from '@api/client';
import { UNIFIED_PHIL_ASSISTANT_KEY } from '@lib/philConstants';

/**
 * Shared helpers for working with the `phil_conversations` table.
 *
 * Private to the intelligence domain \u2014 not re-exported from the
 * intelligenceApi barrel. Consumed only by `./conversations.ts`.
 */

export const PHIL_CONVERSATION_BASE_COLUMNS = [
  'id',
  'session_title',
  'updated_at',
  'messages',
  'assistant_key',
  'mode_key',
  'last_job_status',
  'branched_from_conversation_id',
  'branched_from_message_index',
  'branch_label',
  'archived_at',
  'pinned_at',
  'user_id',
].join(', ');

export const PHIL_CONVERSATION_OPTIONAL_COLUMNS = [
  'workspace_label',
  'shared_with_org_at',
] as const;

/** phil_conversations columns before workspace_label / org-share migrations (see supabase/migrations/20260407*.sql). */
export const PHIL_CONVERSATIONS_SELECT_LEGACY =
  'id, session_title, updated_at, messages, assistant_key, mode_key, last_job_status, branched_from_conversation_id, branched_from_message_index, branch_label, archived_at, pinned_at, user_id';

export const isMissingPhilConversationColumnError = (
  error: unknown,
  column: (typeof PHIL_CONVERSATION_OPTIONAL_COLUMNS)[number],
) => {
  const message =
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
      ? (error as { message: string }).message
      : '';

  if (!message) return false;
  return (
    message.includes(`'${column}' column of 'phil_conversations'`) ||
    message.includes(`column "${column}" of relation "phil_conversations" does not exist`) ||
    (message.includes(column) && message.toLowerCase().includes('schema cache'))
  );
};

/** PostgREST 400 when the `.or(..., shared_with_org_at...)` filter fails (column missing / cache drift). */
export const shouldRetryPhilConversationListWithoutSharedOrgFilter = (error: unknown): boolean => {
  const msg = postgrestErrorMessage(error).toLowerCase();
  if (!msg) return false;
  return (
    msg.includes('shared_with_org_at') ||
    msg.includes('failed to parse') ||
    (msg.includes('filter') && msg.includes('or'))
  );
};

export const stripUnsupportedPhilConversationFields = (
  payload: Record<string, unknown>,
  error: unknown,
) => {
  const nextPayload = { ...payload };
  let removedAny = false;

  for (const column of PHIL_CONVERSATION_OPTIONAL_COLUMNS) {
    if (column in nextPayload && isMissingPhilConversationColumnError(error, column)) {
      delete nextPayload[column];
      removedAny = true;
    }
  }

  return removedAny ? nextPayload : null;
};

export const buildPhilConversationSelect = (
  omittedColumns: Array<(typeof PHIL_CONVERSATION_OPTIONAL_COLUMNS)[number]> = [],
) =>
  [
    PHIL_CONVERSATION_BASE_COLUMNS,
    ...PHIL_CONVERSATION_OPTIONAL_COLUMNS.filter((column) => !omittedColumns.includes(column)),
  ].join(', ');

export const normalizeConversationRow = (
  row: Record<string, unknown>,
  fallbackAssistantKey: string = UNIFIED_PHIL_ASSISTANT_KEY,
) => {
  const branchIndex = (row as { branched_from_message_index?: unknown })
    .branched_from_message_index;
  return {
    ...row,
    session_title:
      (row as { session_title?: unknown }).session_title ||
      (row as { title?: unknown }).title ||
      'Conversation',
    assistant_key: (row as { assistant_key?: unknown }).assistant_key || fallbackAssistantKey,
    mode_key:
      (row as { mode_key?: unknown }).mode_key ||
      (row as { assistant_key?: unknown }).assistant_key ||
      'phil',
    last_job_status: (row as { last_job_status?: unknown }).last_job_status || null,
    branched_from_conversation_id:
      (row as { branched_from_conversation_id?: unknown }).branched_from_conversation_id || null,
    branched_from_message_index: typeof branchIndex === 'number' ? branchIndex : null,
    branch_label: (row as { branch_label?: unknown }).branch_label || null,
    archived_at: (row as { archived_at?: unknown }).archived_at || null,
    pinned_at: (row as { pinned_at?: unknown }).pinned_at || null,
    workspace_label: (row as { workspace_label?: unknown }).workspace_label ?? null,
    user_id: (row as { user_id?: unknown }).user_id ?? null,
    shared_with_org_at: (row as { shared_with_org_at?: unknown }).shared_with_org_at ?? null,
  };
};

/** PostgREST when a column exists in client types but not yet in the linked DB (migrations not applied). */
export const postgrestErrorMessage = (error: unknown): string => {
  if (!error || typeof error !== 'object') return '';
  const e = error as { message?: unknown; details?: unknown; hint?: unknown };
  const parts = [e.message, e.details, e.hint]
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((s) => s.trim());
  return parts.join(' ');
};

export const isPostgrestSchemaCacheError = (error: unknown): boolean =>
  postgrestErrorMessage(error).includes('schema cache');

// ── Low-level phil_conversations read / write helpers ───────────────────────

export const runPhilConversationWrite = async ({
  existingId,
  payload,
}: {
  existingId?: string | null;
  payload: Record<string, unknown>;
}) => {
  const runWrite = (nextPayload: Record<string, unknown>) =>
    existingId
      ? api.supabase
          .from('phil_conversations')
          .upsert({ ...nextPayload, id: existingId }, { onConflict: 'id' })
          .select()
          .single()
      : api.supabase.from('phil_conversations').insert(nextPayload).select().single();

  const primary = await runWrite(payload);
  if (!primary.error) return primary;

  const fallbackPayload = stripUnsupportedPhilConversationFields(payload, primary.error);
  if (!fallbackPayload) return primary;

  return runWrite(fallbackPayload);
};

export const runPhilConversationUpdate = async ({
  conversationId,
  payload,
}: {
  conversationId: string;
  payload: Record<string, unknown>;
}) => {
  const runUpdate = (nextPayload: Record<string, unknown>) =>
    api.supabase
      .from('phil_conversations')
      .update(nextPayload)
      .eq('id', conversationId)
      .select('*')
      .maybeSingle();

  const primary = await runUpdate(payload);
  if (!primary.error) return primary;

  const fallbackPayload = stripUnsupportedPhilConversationFields(payload, primary.error);
  if (!fallbackPayload || Object.keys(fallbackPayload).length === 0) return primary;

  return runUpdate(fallbackPayload);
};

export const runPhilConversationInsert = async (payload: Record<string, unknown>) => {
  const primary = await api.supabase
    .from('phil_conversations')
    .insert(payload)
    .select('*')
    .single();

  if (!primary.error) return primary;

  const fallbackPayload = stripUnsupportedPhilConversationFields(payload, primary.error);
  if (!fallbackPayload) return primary;

  return api.supabase.from('phil_conversations').insert(fallbackPayload).select('*').single();
};

export const listPhilConversationsPrimary = async ({
  nonprofitId,
  userId,
  assistantKey,
}: {
  nonprofitId: string;
  userId: string;
  assistantKey: string;
}) => {
  let omittedColumns: Array<(typeof PHIL_CONVERSATION_OPTIONAL_COLUMNS)[number]> = [];
  let includeSharedOrgFilter = true;

  for (let attempts = 0; attempts <= PHIL_CONVERSATION_OPTIONAL_COLUMNS.length; attempts += 1) {
    const query = api.supabase
      .from('phil_conversations')
      .select(buildPhilConversationSelect(omittedColumns))
      .eq('nonprofit_id', nonprofitId)
      .eq('assistant_key', assistantKey);

    const primary = await (
      includeSharedOrgFilter
        ? query.or(`user_id.eq.${userId},shared_with_org_at.not.is.null`)
        : query.eq('user_id', userId)
    ).order('updated_at', { ascending: false });

    if (!primary.error) return primary;

    if (
      includeSharedOrgFilter &&
      (isMissingPhilConversationColumnError(primary.error, 'shared_with_org_at') ||
        shouldRetryPhilConversationListWithoutSharedOrgFilter(primary.error))
    ) {
      includeSharedOrgFilter = false;
      omittedColumns = [...new Set([...omittedColumns, 'shared_with_org_at'])] as Array<
        (typeof PHIL_CONVERSATION_OPTIONAL_COLUMNS)[number]
      >;
      continue;
    }

    const missingColumn = PHIL_CONVERSATION_OPTIONAL_COLUMNS.find(
      (column) =>
        !omittedColumns.includes(column) &&
        isMissingPhilConversationColumnError(primary.error, column),
    );

    if (!missingColumn) return primary;

    omittedColumns = [...omittedColumns, missingColumn];
  }

  return {
    data: null,
    error: new Error('Unable to list Phil conversations from the primary store.'),
  };
};
