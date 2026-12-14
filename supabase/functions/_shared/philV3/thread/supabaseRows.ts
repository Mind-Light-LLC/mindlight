/**
 * The Postgres-backed `ThreadRowsClient` (Edge / Deno runtime).
 *
 * Every query carries the proven owner's workspace, and every `phil_sessions`
 * query carries the proven user too. Never select `phil_sessions.channels`
 * here: it holds a `session_token`.
 *
 * Shapes verified live on 2026-10-19
 * (.claude/plans/2026-10-19-phil-thread-store/schema-attestation.md). No `any`,
 * no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { RowsResult, ThreadOwner, ThreadRowsClient } from './types.ts';

export const THREAD_MESSAGE_COLUMNS =
  'id, thread_id, seq, role, channel, content, turn_id, author_user_id, created_at';

/** ON CONFLICT (thread_id, idempotency_key) DO NOTHING: a duplicate returns no row. */
const SKIP_DUPLICATE_KEY = { onConflict: 'thread_id,idempotency_key', ignoreDuplicates: true };

function result(data: unknown, error: { message: string } | null): RowsResult {
  if (error) return { rows: [], error: error.message };
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  return { rows, error: null };
}

export function supabaseThreadRows(client: SupabaseClient): ThreadRowsClient {
  return {
    async selectOwnedThread(owner: ThreadOwner, threadId: string) {
      const { data, error } = await client
        .from('phil_sessions')
        .select('id')
        .eq('id', threadId)
        .eq('user_id', owner.userId)
        .eq('nonprofit_id', owner.nonprofitId)
        .limit(1);
      return result(data, error);
    },

    async selectLatestThread(owner: ThreadOwner) {
      // `id` breaks ties: four people already hold two active threads in one org.
      const { data, error } = await client
        .from('phil_sessions')
        .select('id, last_activity_at')
        .eq('user_id', owner.userId)
        .eq('nonprofit_id', owner.nonprofitId)
        .eq('state', 'active')
        .order('last_activity_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(1);
      return result(data, error);
    },

    async insertMessage(row: Record<string, unknown>) {
      const { data, error } = await client
        .from('phil_thread_messages')
        .upsert(row, SKIP_DUPLICATE_KEY)
        .select('id, seq');
      return result(data, error);
    },

    async selectTail(owner: ThreadOwner, threadId: string, limit: number) {
      const { data, error } = await client
        .from('phil_thread_messages')
        .select(THREAD_MESSAGE_COLUMNS)
        .eq('thread_id', threadId)
        .eq('nonprofit_id', owner.nonprofitId)
        .is('deleted_at', null)
        .order('seq', { ascending: false })
        .limit(limit);
      return result(data, error);
    },
  };
}
