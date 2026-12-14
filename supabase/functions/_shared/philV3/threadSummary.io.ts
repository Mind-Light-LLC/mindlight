/**
 * Conversation summaries: the reads and writes (Edge / Deno runtime). The design
 * and the rations are in threadSummary.ts.
 *
 * One row per conversation in `phil_memory_entries`: memory_type `episodic`,
 * scope `user`, visibility `private`, status `active`, provided_or_inferred
 * `inferred`, `profile_id` the conversation's owner, `conversation_id` the chat,
 * structured_payload `{ kind: 'thread_summary', through }`. The natural key is
 * (nonprofit_id, conversation_id, kind), exactly like the working-memory row
 * (philWorkingMemory.ts), and for the same reason: `fingerprint` is generated
 * from content, so a summary is updated in place, and an insert that collides
 * with another conversation's identical text retries once with a short
 * discriminator.
 *
 * Every read is scoped to the org AND the owner, from verified inputs only (the
 * runner's membership-checked ids, or the job row). A conversation that is not
 * the owner's, or not in the org, reads as absent. Everything here is fail-soft
 * except the job's own write, which reports its failure so the job can retry.
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { RecordAccess } from './access/recordKinds.ts';
import { canReadUnclassifiedContext } from './access/unclassifiedContext.ts';
import {
  compactJobKey,
  KEEP_RECENT_TURNS,
  THREAD_SUMMARY_KIND,
  threadTurns,
  type ThreadTurn,
} from './threadSummary.ts';

export const THREAD_COMPACT_KIND = 'thread_compact' as const;

const MEMORY_TABLE = 'phil_memory_entries';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ThreadScope {
  nonprofitId: string;
  userId: string;
  conversationId: string;
  recordAccess?: RecordAccess | null;
}

export interface StoredThreadSummary {
  id: string;
  content: string;
  through: number;
}

function validScope(scope: ThreadScope): boolean {
  return (
    canReadUnclassifiedContext(scope.recordAccess) &&
    scope.nonprofitId.trim().length > 0 &&
    UUID_RE.test(scope.userId) &&
    UUID_RE.test(scope.conversationId)
  );
}

function throughOf(payload: unknown): number {
  const raw =
    payload && typeof payload === 'object' ? (payload as { through?: unknown }).through : 0;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

/** The conversation's summary, or null (none yet, wrong owner, or the read failed). */
export async function loadThreadSummary(
  client: SupabaseClient,
  scope: ThreadScope,
): Promise<StoredThreadSummary | null> {
  if (!validScope(scope)) return null;
  try {
    const { data, error } = await client
      .from(MEMORY_TABLE)
      .select('id, content, structured_payload')
      .eq('nonprofit_id', scope.nonprofitId)
      .eq('conversation_id', scope.conversationId)
      .eq('profile_id', scope.userId)
      .eq('assistant_key', 'phil')
      .eq('memory_type', 'episodic')
      .eq('scope', 'user')
      .eq('visibility', 'private')
      .eq('structured_payload->>kind', THREAD_SUMMARY_KIND)
      .in('status', ['active', 'approved'])
      .is('valid_to', null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) return null;
    const row = data[0] as Record<string, unknown>;
    const content = typeof row.content === 'string' ? row.content.trim() : '';
    const id = typeof row.id === 'string' ? row.id : '';
    if (!content || !id) return null;
    return { id, content, through: throughOf(row.structured_payload) };
  } catch {
    return null;
  }
}

/** The owner's conversation turns, or null when it is not theirs, not the org's, or unreadable. */
export async function loadConversationTurns(
  client: SupabaseClient,
  scope: ThreadScope,
): Promise<ThreadTurn[] | null> {
  if (!validScope(scope)) return null;
  try {
    const { data, error } = await client
      .from('phil_conversations')
      .select('nonprofit_id, user_id, messages')
      .eq('id', scope.conversationId)
      .eq('nonprofit_id', scope.nonprofitId)
      .eq('user_id', scope.userId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as Record<string, unknown>;
    if (row.nonprofit_id !== scope.nonprofitId || row.user_id !== scope.userId) return null;
    return threadTurns(row.messages);
  } catch {
    return null;
  }
}

/** Write the summary in place (or insert the first one). Returns an error message, or null. */
export async function saveThreadSummary(
  client: SupabaseClient,
  scope: ThreadScope,
  summary: { content: string; through: number; existingId: string | null; now: Date },
): Promise<string | null> {
  const row = (content: string) => ({
    nonprofit_id: scope.nonprofitId,
    conversation_id: scope.conversationId,
    assistant_key: 'phil',
    memory_type: 'episodic',
    scope: 'user',
    status: 'active',
    visibility: 'private',
    profile_id: scope.userId,
    provided_or_inferred: 'inferred',
    content,
    structured_payload: { kind: THREAD_SUMMARY_KIND, through: summary.through },
    source_refs: [{ kind: 'conversation', id: scope.conversationId, through: summary.through }],
    confidence: 0.6,
    pinned: false,
    importance: 2,
    updated_at: summary.now.toISOString(),
  });
  const write = async (content: string) => {
    const res = summary.existingId
      ? await client.from(MEMORY_TABLE).update(row(content)).eq('id', summary.existingId)
      : await client.from(MEMORY_TABLE).insert(row(content));
    return res.error ?? null;
  };
  let error = await write(summary.content);
  if (error?.code === '23505') {
    error = await write(`${summary.content} [${scope.conversationId.slice(0, 8)}]`);
  }
  return error ? error.message || 'summary write failed' : null;
}

export type CompactEnqueueResult = 'queued' | 'duplicate' | 'failed';

/** Queue the compaction job for this step of the conversation. Never throws. */
export async function enqueueThreadCompact(
  client: SupabaseClient,
  scope: ThreadScope,
  now: Date,
): Promise<CompactEnqueueResult> {
  if (!validScope(scope)) return 'failed';
  try {
    const { error } = await client.from('phil_jobs').insert({
      nonprofit_id: scope.nonprofitId,
      user_id: scope.userId,
      job_type: THREAD_COMPACT_KIND,
      status: 'pending',
      lane: 'worker',
      payload: { conversationId: scope.conversationId },
      idempotency_key: compactJobKey(scope.conversationId, now),
      run_after: now.toISOString(),
    });
    if (error?.code === '23505') return 'duplicate';
    return error ? 'failed' : 'queued';
  } catch {
    return 'failed';
  }
}

export interface TurnSummaryInput {
  nonprofitId: string;
  userId: string;
  conversationId?: string | null;
  historyLength: number;
  recordAccess?: RecordAccess | null;
  now?: Date;
}

/**
 * What one turn carries: the conversation's summary when its window is full, and
 * a queued compaction so the next turn's summary covers what just left the
 * window. Off flag, no conversation, or a short history: null and nothing queued.
 * Fail-soft: a failed read is no summary, and the enqueue is never awaited by
 * the turn's answer.
 */
export async function summaryForTurn(
  client: SupabaseClient,
  input: TurnSummaryInput,
  enabled: boolean,
): Promise<string | null> {
  const conversationId = input.conversationId?.trim() ?? '';
  if (
    !enabled ||
    !conversationId ||
    input.historyLength < KEEP_RECENT_TURNS ||
    !canReadUnclassifiedContext(input.recordAccess)
  )
    return null;
  const scope: ThreadScope = {
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    conversationId,
    recordAccess: input.recordAccess,
  };
  void enqueueThreadCompact(client, scope, input.now ?? new Date());
  const stored = await loadThreadSummary(client, scope);
  return stored?.content ?? null;
}
