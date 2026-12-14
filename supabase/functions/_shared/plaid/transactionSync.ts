/**
 * Plaid transaction sync and the Plaid -> financial_transactions projection.
 *
 * Moved out of plaid-api/index.ts so plaid-webhook can run the same sync. A
 * Deno function's index.ts calls serve() at import time, so it can never be
 * imported by another function: shared processing has to live under _shared/.
 * Same rule the Stripe webhook split follows.
 *
 * Every sync path (manual "Sync Now", webhook delivery) runs through
 * syncTransactionsForItem, which also records the run on the canonical
 * connector platform (integration_connectors + integration_sync_runs) so the
 * workspace Integrations surface sees Plaid the same way it sees QuickBooks.
 * Platform recording is best-effort: a telemetry failure never blocks the
 * actual ledger writes.
 */
import { decryptToken } from '../encryption.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import { FINANCE_SOURCE_MAPPING_VERSION } from '../finance/sourceCurrency.ts';
import { ensureIntegrationConnector, finalizeSyncRun, startSyncRun } from '../connectorPlatform.ts';
import {
  attachRecurringMatches,
  fetchActiveRecurringExpenses,
  getTransactionType,
  mapPlaidCategory,
  normalizePlaidTransaction,
  type RawPlaidTransaction,
  type RecurringReaderClient,
} from './recurringMatcher.ts';

export { getTransactionType, mapPlaidCategory, normalizePlaidTransaction };

export const PLAID_CURRENCY_MAPPING = {
  mappingVersion: FINANCE_SOURCE_MAPPING_VERSION,
  sourceFields: [
    'amount',
    'iso_currency_code',
    'date',
    'transaction_id',
    'personal_finance_category',
  ],
  mappedFields: [
    'amount',
    'currency',
    'transaction_date',
    'external_id',
    'transaction_type',
    'raw_data',
    'reconciliation_meta',
  ],
};

/**
 * Upserts the canonical integration_connectors row for this org's Plaid link.
 * One row per (nonprofit, provider); account_metadata carries the most recent
 * Item touched. Best-effort by design — returns null rather than throwing.
 */
export async function ensurePlaidConnector(
  supabase: any,
  nonprofitId: string,
  accountMetadata: Record<string, unknown> = {},
): Promise<any | null> {
  try {
    return await ensureIntegrationConnector(supabase, {
      nonprofitId,
      provider: 'plaid',
      status: 'connected',
      certificationStatus: 'pending',
      accountMetadata,
    });
  } catch (err) {
    console.error('[PLAID] connector platform ensure failed:', (err as Error).message);
    return null;
  }
}

async function recordFailedRun(
  supabase: any,
  connector: any,
  run: any,
  nonprofitId: string,
  errorMessage: string,
  cursor: string,
) {
  if (!connector || !run) return;
  try {
    await finalizeSyncRun(supabase, {
      connectorId: connector.id,
      runId: run.id,
      nonprofitId,
      provider: 'plaid',
      sourceFields: PLAID_CURRENCY_MAPPING.sourceFields,
      mappedFields: PLAID_CURRENCY_MAPPING.mappedFields,
      errors: [{ message: errorMessage }],
      cursor: { sync_cursor: cursor },
      startedAt: run.started_at,
    });
  } catch (err) {
    console.error('[PLAID] failed-run recording failed:', (err as Error).message);
    // The connector may be stuck on 'syncing'; put it back on an error footing.
    await supabase
      .from('integration_connectors')
      .update({ status: 'error', error_message: errorMessage })
      .eq('id', connector.id)
      .then(
        () => {},
        () => {},
      );
  }
}

export async function syncTransactionsForItem(
  itemId: string,
  supabase: any,
  baseUrl: string,
  clientId: string,
  secret: string,
): Promise<{ added: number; modified: number; removed: number; error?: string }> {
  const { data: connection, error: connError } = await supabase
    .from('plaid_connections')
    .select('*')
    .eq('item_id', itemId)
    .eq('status', 'active')
    .single();
  if (connError || !connection)
    return { added: 0, modified: 0, removed: 0, error: `No active connection for item ${itemId}` };

  const nonprofitId = connection.nonprofit_id;
  let cursor = connection.sync_cursor || '';

  const connector = await ensurePlaidConnector(supabase, nonprofitId, {
    item_id: connection.item_id,
    institution_id: connection.institution_id,
    institution_name: connection.institution_name,
  });
  let run: any = null;
  if (connector) {
    try {
      run = await startSyncRun(supabase, {
        connectorId: connector.id,
        nonprofitId,
        provider: 'plaid',
        mode: cursor ? 'incremental' : 'full',
        ...PLAID_CURRENCY_MAPPING,
      });
    } catch (err) {
      console.error('[PLAID] sync-run start failed:', (err as Error).message);
    }
  }

  const recurringCandidates = await fetchActiveRecurringExpenses(
    supabase as RecurringReaderClient,
    nonprofitId,
  );

  let hasMore = true;
  let totalAdded = 0,
    totalModified = 0,
    totalRemoved = 0;

  while (hasMore) {
    const decryptedToken = await decryptToken(connection.access_token);

    const syncPayload: any = {
      client_id: clientId,
      secret,
      access_token: decryptedToken,
      options: { include_personal_finance_category: true },
    };
    if (cursor) syncPayload.cursor = cursor;

    const response = await fetchNoRedirect(`${baseUrl}/transactions/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(syncPayload),
    });
    const data = await response.json();
    if (!response.ok) {
      const message = data.error_message || 'Transaction sync failed';
      // Stamp the connection so the UI can say WHY the bank feed is stale.
      // ITEM_LOGIN_REQUIRED is the re-link case and gets its own status.
      await supabase
        .from('plaid_connections')
        .update(
          data.error_code === 'ITEM_LOGIN_REQUIRED'
            ? {
                status: 'login_required',
                error_code: data.error_code,
                error_message: 'Bank login has expired. Please re-link your bank account.',
              }
            : { error_code: data.error_code || 'SYNC_FAILED', error_message: message },
        )
        .eq('id', connection.id);
      await recordFailedRun(supabase, connector, run, nonprofitId, message, cursor);
      return {
        added: totalAdded,
        modified: totalModified,
        removed: totalRemoved,
        error: message,
      };
    }

    if (data.added?.length > 0) {
      const normalized = attachRecurringMatches(
        data.added.map((txn: RawPlaidTransaction) =>
          normalizePlaidTransaction(
            txn,
            nonprofitId,
            connector?.id ?? null,
            connection.institution_name,
          ),
        ),
        recurringCandidates,
      );
      const { error } = await supabase.from('financial_transactions').upsert(normalized, {
        onConflict: 'nonprofit_id,source,external_id',
        ignoreDuplicates: false,
      });
      if (!error) totalAdded += data.added.length;
    }

    if (data.modified?.length > 0) {
      const normalized = data.modified.map((txn: any) =>
        normalizePlaidTransaction(
          txn,
          nonprofitId,
          connector?.id ?? null,
          connection.institution_name,
        ),
      );
      const { error } = await supabase.from('financial_transactions').upsert(normalized, {
        onConflict: 'nonprofit_id,source,external_id',
        ignoreDuplicates: false,
      });
      if (!error) totalModified += data.modified.length;
    }

    if (data.removed?.length > 0) {
      const removedIds = data.removed.map((t: any) => t.transaction_id);
      const { error } = await supabase
        .from('financial_transactions')
        .update({ status: 'void' })
        .eq('nonprofit_id', nonprofitId)
        .eq('source', 'plaid')
        .in('external_id', removedIds);
      if (!error) totalRemoved += data.removed.length;
    }

    cursor = data.next_cursor;
    hasMore = data.has_more;
    if (totalAdded + totalModified + totalRemoved > 10000) hasMore = false;
  }

  await supabase
    .from('plaid_connections')
    .update({
      sync_cursor: cursor,
      transactions_last_synced_at: new Date().toISOString(),
      last_sync_at: new Date().toISOString(),
      error_code: null,
      error_message: null,
    })
    .eq('id', connection.id);

  if (connector && run) {
    try {
      const totals = { transactions: { count: totalAdded + totalModified } };
      await finalizeSyncRun(supabase, {
        connectorId: connector.id,
        runId: run.id,
        nonprofitId,
        provider: 'plaid',
        sourceFields: PLAID_CURRENCY_MAPPING.sourceFields,
        mappedFields: PLAID_CURRENCY_MAPPING.mappedFields,
        sourceTotals: totals,
        syncedTotals: totals,
        canonicalTotals: totals,
        cursor: { sync_cursor: cursor },
        startedAt: run.started_at,
      });
    } catch (err) {
      console.error('[PLAID] sync-run finalize failed:', (err as Error).message);
    }
  }

  return { added: totalAdded, modified: totalModified, removed: totalRemoved };
}

/**
 * Runs syncTransactionsForItem across every active connection of an org (or
 * one connection when connectionId is given). This is the manual "Sync Now"
 * entry; plaid-webhook targets a single Item directly.
 */
export async function syncTransactionsForNonprofit(
  nonprofitId: string,
  supabase: any,
  baseUrl: string,
  clientId: string,
  secret: string,
  connectionId?: string,
): Promise<{
  success: boolean;
  synced: number;
  added: number;
  modified: number;
  removed: number;
  connections: number;
  errors?: string[];
  syncedAt: string;
  message?: string;
}> {
  let connectionsQuery = supabase
    .from('plaid_connections')
    .select('id, item_id, institution_name')
    .eq('nonprofit_id', nonprofitId)
    .eq('status', 'active');
  if (connectionId) connectionsQuery = connectionsQuery.eq('id', connectionId);

  const { data: connections, error: connError } = await connectionsQuery;
  if (connError) throw new Error(`Failed to fetch Plaid connections: ${connError.message}`);

  if (!connections || connections.length === 0) {
    return {
      success: true,
      message: 'No active Plaid connections found',
      synced: 0,
      added: 0,
      modified: 0,
      removed: 0,
      connections: 0,
      syncedAt: new Date().toISOString(),
    };
  }

  let totalAdded = 0,
    totalModified = 0,
    totalRemoved = 0;
  const errors: string[] = [];

  for (const connection of connections) {
    try {
      const result = await syncTransactionsForItem(
        connection.item_id,
        supabase,
        baseUrl,
        clientId,
        secret,
      );
      totalAdded += result.added;
      totalModified += result.modified;
      totalRemoved += result.removed;
      if (result.error) {
        errors.push(`${connection.institution_name || connection.id}: ${result.error}`);
      }
    } catch (connErr) {
      errors.push(`Connection ${connection.id}: ${(connErr as Error).message}`);
    }
  }

  return {
    success: errors.length === 0,
    synced: totalAdded + totalModified,
    added: totalAdded,
    modified: totalModified,
    removed: totalRemoved,
    connections: connections.length,
    errors: errors.length > 0 ? errors : undefined,
    syncedAt: new Date().toISOString(),
  };
}
