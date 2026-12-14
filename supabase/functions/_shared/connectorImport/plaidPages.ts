/**
 * Plaid `/transactions/sync` chunked slice source (`connectorImport/plaidPages.ts`).
 *
 * Walks Plaid's delta feed one cursor page at a time across 20s worker slices,
 * applying `added`, `modified`, and `removed` transaction batches into
 * `financial_transactions` and persisting the Plaid `sync_cursor` watermark on
 * `integration_connectors.cursor` and `plaid_connections`. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { asObj } from '../adapters/specDrivenMapping.ts';
import { loadConnectorTokens } from '../connectorCredentials.ts';
import { getPlaidConfig } from '../plaid/config.ts';
import { normalizePlaidTransaction } from '../plaid/transactionSync.ts';
import { fetchPlaidTransactionsSyncPage, PlaidSyncError } from '../plaid/transactionsSyncWalk.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import { mergeMindlightOverlays } from './custodyPolicy.ts';
import {
  type ChunkedConnectorSliceSource,
  type ChunkedSlicePageInput,
  type ChunkedSlicePageOutcome,
  ConnectorAuthError,
  type ImportCursor,
  type QuarantinedRecord,
  RateLimitRetryError,
} from './types.ts';

export interface PlaidSliceDeps {
  requestPage?: (cursor: string) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxInlineWaitMs?: number;
  resolveAuth?: (nonprofitId: string) => Promise<{
    accessToken: string;
    clientId: string;
    secret: string;
    baseUrl: string;
  }>;
}

const AUTH_PLAID_CODES = new Set([
  'ITEM_LOGIN_REQUIRED',
  'INVALID_ACCESS_TOKEN',
  'INVALID_API_KEYS',
]);

async function loadExistingPlaidOverlays(
  client: SupabaseClient,
  nonprofitId: string,
  externalIds: string[],
): Promise<Map<string, Record<string, unknown>>> {
  const out = new Map<string, Record<string, unknown>>();
  if (!externalIds.length) return out;
  try {
    const { data } = await client
      .from('financial_transactions')
      .select('external_id, raw_data')
      .eq('nonprofit_id', nonprofitId)
      .eq('source', 'plaid')
      .in('external_id', externalIds);
    for (const r of Array.isArray(data) ? data : []) {
      const row = asObj(r);
      if (typeof row.external_id === 'string') {
        out.set(row.external_id, asObj(row.raw_data));
      }
    }
  } catch {
    /* Optional overlay read on minimal stubs. */
  }
  return out;
}

export function createPlaidSliceSource(
  client: SupabaseClient,
  deps: PlaidSliceDeps = {},
): ChunkedConnectorSliceSource {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const maxInlineWaitMs = deps.maxInlineWaitMs ?? 5_000;

  return {
    provider: 'plaid',

    async processPage(input: ChunkedSlicePageInput): Promise<ChunkedSlicePageOutcome> {
      const { nonprofitId, connectorId, runId, cursor, nowIso, signal } = input;
      if (signal.aborted) throw new Error('Plaid import slice ran out of time');

      const { data: connRow } = await client
        .from('integration_connectors')
        .select('account_metadata, cursor')
        .eq('id', connectorId)
        .eq('nonprofit_id', nonprofitId)
        .maybeSingle();
      const connObj = asObj(connRow);
      const accountMeta = asObj(connObj.account_metadata);
      const storedCursorBag = asObj(connObj.cursor);
      const institutionName =
        typeof accountMeta.institution_name === 'string' ? accountMeta.institution_name : null;
      const itemId = typeof accountMeta.item_id === 'string' ? accountMeta.item_id : null;

      const effectiveCursor =
        cursor.cursor && cursor.cursor.length > 0
          ? cursor.cursor
          : cursor.page === 0 && typeof storedCursorBag.sync_cursor === 'string'
            ? storedCursorBag.sync_cursor
            : '';

      const requestPage =
        deps.requestPage ??
        (async (pageCursor: string) => {
          const auth = deps.resolveAuth
            ? await deps.resolveAuth(nonprofitId)
            : await (async () => {
                const tokens = await loadConnectorTokens(client, nonprofitId, 'plaid');
                if (!tokens?.accessToken) {
                  throw new ConnectorAuthError('plaid', 401, 'Plaid access token missing');
                }
                const cfg = getPlaidConfig();
                return { accessToken: tokens.accessToken, ...cfg };
              })();
          return await fetchNoRedirect(`${auth.baseUrl}/transactions/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_id: auth.clientId,
              secret: auth.secret,
              access_token: auth.accessToken,
              ...(pageCursor ? { cursor: pageCursor } : {}),
              options: { include_personal_finance_category: true },
            }),
          });
        });

      let page;
      try {
        const res = await fetchPlaidTransactionsSyncPage({
          requestPage,
          cursor: effectiveCursor,
          sleep,
          now,
          maxInlineWaitMs,
          onRateLimitExceedsSlice: (ms) => new RateLimitRetryError('plaid', ms),
        });
        page = res.page;
      } catch (err) {
        if (err instanceof RateLimitRetryError || err instanceof ConnectorAuthError) throw err;
        if (
          err instanceof PlaidSyncError &&
          (err.status === 401 ||
            err.status === 403 ||
            (err.errorCode !== null && AUTH_PLAID_CODES.has(err.errorCode)))
        ) {
          throw new ConnectorAuthError('plaid', err.status, err.message);
        }
        throw err;
      }

      const quarantined: QuarantinedRecord[] = [];
      let amountDelta = 0;
      const combined = [...page.added, ...page.modified];
      const normalizedRows: Record<string, unknown>[] = [];

      for (let i = 0; i < combined.length; i += 1) {
        const raw = asObj(combined[i]);
        const txId = typeof raw.transaction_id === 'string' ? raw.transaction_id.trim() : '';
        if (!txId) {
          quarantined.push({
            external_id: `plaid_tx_${cursor.page}_${i}`,
            phase: 'transactions',
            message: 'Plaid transaction missing transaction_id',
          });
          continue;
        }
        try {
          const row = {
            ...normalizePlaidTransaction(raw, nonprofitId, connectorId, institutionName),
            source_updated_at: nowIso,
            last_sync_run_id: runId,
          };
          const amt = Number(row.amount ?? 0);
          if (Number.isFinite(amt)) amountDelta += Math.abs(amt);
          normalizedRows.push(row);
        } catch (err) {
          quarantined.push({
            external_id: txId,
            phase: 'transactions',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }

      if (normalizedRows.length > 0) {
        const overlays = await loadExistingPlaidOverlays(
          client,
          nonprofitId,
          normalizedRows.map((r) => String(r.external_id ?? '')),
        );
        const mergedRows = normalizedRows.map((r) => ({
          ...r,
          raw_data: mergeMindlightOverlays(r.raw_data, overlays.get(String(r.external_id ?? ''))),
        }));
        const conflictOpts = { onConflict: 'nonprofit_id, source, external_id' };
        const { error } = await client
          .from('financial_transactions')
          .upsert(mergedRows, conflictOpts);
        if (error) throw new Error(`Plaid transaction slice upsert failed: ${error.message}`);
      }

      if (page.removed.length > 0) {
        const removedIds = page.removed
          .map((item) => asObj(item).transaction_id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0);
        if (removedIds.length > 0) {
          const { error } = await client
            .from('financial_transactions')
            .update({ status: 'void' })
            .eq('nonprofit_id', nonprofitId)
            .eq('source', 'plaid')
            .in('external_id', removedIds);
          if (error) throw new Error(`Plaid removed-transaction void failed: ${error.message}`);
        }
      }

      const watermark = page.nextCursor || effectiveCursor;
      if (watermark) {
        await client
          .from('integration_connectors')
          .update({
            cursor: { ...storedCursorBag, sync_cursor: watermark },
            updated_at: nowIso,
          })
          .eq('id', connectorId)
          .eq('nonprofit_id', nonprofitId);
        if (itemId) {
          try {
            await client
              .from('plaid_connections')
              .update({
                sync_cursor: watermark,
                transactions_last_synced_at: nowIso,
                last_sync_at: nowIso,
                error_code: null,
                error_message: null,
              })
              .eq('nonprofit_id', nonprofitId)
              .eq('item_id', itemId);
          } catch {
            /* Best-effort legacy plaid_connections mirror. */
          }
        }
      }

      if (page.hasMore && !page.nextCursor) {
        throw new Error('Plaid reported has_more=true without returning next_cursor');
      }

      const nextCursor: ImportCursor | null =
        page.hasMore && page.nextCursor
          ? {
              phase: 'transactions',
              page: cursor.page + 1,
              cursor: page.nextCursor,
            }
          : null;

      return {
        nextCursor,
        countsDelta: normalizedRows.length > 0 ? { transactions: normalizedRows.length } : {},
        amountDelta,
        quarantined,
      };
    },
  };
}
