/**
 * Live binder for `startKindfulImport` and `startConnectorImport` (Edge / Deno).
 *
 * Service role, org scoped. Reads the connector row, optionally opens the
 * initial `'running'` sync run (`integration_connectors.status = 'syncing'`),
 * inserts the first `phil_jobs` row, and records the promise through the ledger.
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { defaultPromiseStore } from '../philPromises/live.ts';
import { createConnectorImportStore } from './store.ts';
import { CONNECTOR_IMPORT_KIND, type ImportConnector } from './types.ts';
import type {
  KindfulConnectorRef,
  StartConnectorImportDb,
  StartKindfulImportDb,
  StartKindfulLedger,
} from './startFromChat.ts';

function rec(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function createStartConnectorImportDb(client: SupabaseClient): StartConnectorImportDb {
  const store = createConnectorImportStore(client);

  async function lookupConnector(
    nonprofitId: string,
    provider: ImportConnector,
  ): Promise<KindfulConnectorRef | null> {
    const { data, error } = await client
      .from('integration_connectors')
      .select('id, status, is_enabled')
      .eq('nonprofit_id', nonprofitId)
      .eq('provider', provider)
      .maybeSingle();
    if (error) throw new Error(`${provider} connector lookup failed: ${error.message}`);
    const row = rec(data);
    const id = text(row.id);
    if (!id) return null;
    return {
      id,
      enabled: row.is_enabled !== false && row.status !== 'disconnected' && row.status !== 'draft',
    };
  }

  return {
    findConnector: lookupConnector,

    findKindfulConnector(nonprofitId) {
      return lookupConnector(nonprofitId, 'kindful');
    },

    async openInitialSyncRun({ nonprofitId, connectorId, provider, rootJobKey, sourceTotals }) {
      return await store.openSyncRun({
        nonprofitId,
        connectorId,
        rootJobId: rootJobKey,
        provider,
        sourceTotals,
      });
    },

    async insertImportJob(input) {
      const { data, error } = await client
        .from('phil_jobs')
        .insert({
          nonprofit_id: input.nonprofitId,
          user_id: input.userId,
          job_type: CONNECTOR_IMPORT_KIND,
          status: 'pending',
          lane: 'worker',
          payload: input.payload,
          idempotency_key: input.idempotencyKey,
          run_after: input.runAfter,
        })
        .select('id')
        .single();
      if (error?.code === '23505') return { duplicate: true };
      if (error) return { failed: error.message };
      const id = text(rec(data).id);
      return id ? { id } : { failed: 'job insert returned no id' };
    },

    async releaseImportJob(input) {
      const { error } = await client
        .from('phil_jobs')
        .update({ payload: input.payload, run_after: input.runAfter })
        .eq('id', input.jobId)
        .eq('nonprofit_id', input.nonprofitId);
      return !error;
    },
  };
}

export function createStartKindfulImportDb(client: SupabaseClient): StartKindfulImportDb {
  return createStartConnectorImportDb(client);
}

/** The process ledger. A missing env throws inside `record`, which the starter treats as "import anyway". */
export function createStartKindfulLedger(): StartKindfulLedger {
  const store = defaultPromiseStore();
  return {
    async record(input) {
      if (!store) throw new Error('promise ledger is not configured');
      const promise = await store.recordPromise({
        nonprofitId: input.nonprofitId,
        userId: input.userId,
        statement: input.statement,
        kind: input.kind,
        ownerJobId: input.ownerJobId,
        threadId: input.threadId,
      });
      return { id: promise.id };
    },
  };
}
