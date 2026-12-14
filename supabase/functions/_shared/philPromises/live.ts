/**
 * The live promise ledger: the PromiseRowsClient over a SERVICE-ROLE
 * supabase-js client (Edge / Deno). Table: public.phil_promises
 * (20261013181826_phil_promises.sql). Every caller resolves the org from a job
 * row or a server-side session, never from a request body or model output.
 * No `any`, no em dashes.
 */

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { getSupabaseAdminKey } from '../supabaseSecretKey.ts';
import { createPromiseStore, PROMISE_COLUMNS } from './store.ts';
import type { PromiseFilter, PromiseRowsClient, PromiseStore, RowsResult } from './types.ts';

const TABLE = 'phil_promises';

function rowsOf(data: unknown, error: { message: string } | null): RowsResult {
  if (error) return { rows: [], error: error.message };
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return {
    rows: list.filter(
      (r): r is Record<string, unknown> => r !== null && typeof r === 'object' && !Array.isArray(r),
    ),
    error: null,
  };
}

export function createSupabasePromiseRows(db: SupabaseClient): PromiseRowsClient {
  return {
    async insert(row) {
      const { data, error } = await db.from(TABLE).insert(row).select(PROMISE_COLUMNS);
      return rowsOf(data, error);
    },
    async update(filter: PromiseFilter, patch) {
      let q = db.from(TABLE).update(patch).is('deleted_at', null);
      if (filter.id) q = q.eq('id', filter.id);
      if (filter.nonprofitId) q = q.eq('nonprofit_id', filter.nonprofitId);
      if (filter.ownerJobId) q = q.eq('owner_job_id', filter.ownerJobId);
      if (filter.status) q = q.eq('status', filter.status);
      if (filter.dueBefore) q = q.lt('due_at', filter.dueBefore);
      const { data, error } = await q.select('id');
      return rowsOf(data, error);
    },
    async select(filter: PromiseFilter, limit) {
      let q = db.from(TABLE).select(PROMISE_COLUMNS).is('deleted_at', null);
      if (filter.id) q = q.eq('id', filter.id);
      if (filter.nonprofitId) q = q.eq('nonprofit_id', filter.nonprofitId);
      if (filter.ownerJobId) q = q.eq('owner_job_id', filter.ownerJobId);
      if (filter.status) q = q.eq('status', filter.status);
      if (filter.dueBefore) q = q.lt('due_at', filter.dueBefore);
      const { data, error } = await q
        .order('due_at', { ascending: true, nullsFirst: false })
        .limit(limit);
      return rowsOf(data, error);
    },
  };
}

let cached: PromiseStore | null | undefined;

/**
 * The service-role ledger built from the function's own env, once per
 * isolate. Null when the env is not configured (tests, local runs).
 */
export function defaultPromiseStore(): PromiseStore | null {
  if (cached !== undefined) return cached;
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = getSupabaseAdminKey();
  cached =
    url.length > 0 && key.length > 0
      ? createPromiseStore(
          createSupabasePromiseRows(
            createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
          ),
        )
      : null;
  return cached;
}
