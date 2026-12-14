/**
 * QuickBooks Online 200k-row chunked slice source (`connectorImport/quickbooksPages.ts`).
 *
 * Walks `accounts` plus all `QB_TRANSACTION_ENDPOINTS` (`purchases`, `bills`,
 * `invoices`, `deposits`, `journal_entries`) one `STARTPOSITION` / `MAXRESULTS`
 * page at a time across worker slices into `chart_of_accounts` and
 * `financial_transactions`. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  type AccountClassification,
  type AccountClassificationMap,
  chartOfAccountsRows,
  type QuickBooksAccount,
} from '../adapters/quickbooks/accountRows.ts';
import { quickbooksApiBaseUrl } from '../adapters/quickbooks/environment.ts';
import { QB_TRANSACTION_ENDPOINTS } from '../adapters/quickbooks/fullSyncWalks.ts';
import { exchangeQuickBooksRefreshToken } from '../adapters/quickbooks/oauth.ts';
import {
  fetchQuickBooksQueryPage,
  type QuickBooksEndpoint,
} from '../adapters/quickbooks/queryWalk.ts';
import {
  type QuickBooksDocument,
  type QuickBooksDocumentLists,
  transactionRows,
} from '../adapters/quickbooks/transactionRows.ts';
import { asObj } from '../adapters/specDrivenMapping.ts';
import { loadConnectorTokens, needsRefresh, saveConnectorTokens } from '../connectorCredentials.ts';
import type { Authorize, RuntimeDeps } from '../connectors/runtime/restApiKey.ts';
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

export const QB_SLICE_ENDPOINTS: readonly QuickBooksEndpoint[] = [
  'accounts',
  ...QB_TRANSACTION_ENDPOINTS,
];

export interface QuickBooksSliceDeps {
  request?: (url: string, init: { headers: Record<string, string> }) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxInlineWaitMs?: number;
  resolveAuth?: (
    nonprofitId: string,
    connectorId: string,
  ) => Promise<{ baseUrl: string; accessToken: string }>;
}

async function resolveLiveQuickBooksAuth(
  client: SupabaseClient,
  nonprofitId: string,
  connectorId: string,
  forceRefresh: boolean,
): Promise<{ baseUrl: string; accessToken: string }> {
  const { data: connRow } = await client
    .from('integration_connectors')
    .select('account_metadata')
    .eq('id', connectorId)
    .eq('nonprofit_id', nonprofitId)
    .maybeSingle();
  const realmIdRaw = asObj(asObj(connRow).account_metadata).realm_id;
  const realmId = typeof realmIdRaw === 'string' ? realmIdRaw.trim() : '';
  if (!realmId) {
    throw new ConnectorAuthError('quickbooks', 401, 'QuickBooks realm_id is missing');
  }
  const baseUrl = `${quickbooksApiBaseUrl()}/v3/company/${encodeURIComponent(realmId)}`;
  const tokens = await loadConnectorTokens(client, nonprofitId, 'quickbooks');
  if (!tokens) {
    throw new ConnectorAuthError('quickbooks', 401, 'No QuickBooks OAuth credentials stored');
  }
  if (!forceRefresh && !needsRefresh(tokens) && tokens.accessToken) {
    return { baseUrl, accessToken: tokens.accessToken };
  }
  if (!tokens.refreshToken) {
    throw new ConnectorAuthError(
      'quickbooks',
      401,
      'QuickBooks access token expired without refresh token',
    );
  }
  const refreshed = asObj(await exchangeQuickBooksRefreshToken(tokens.refreshToken));
  const freshAccess =
    typeof refreshed.access_token === 'string' ? refreshed.access_token.trim() : '';
  if (!freshAccess) {
    throw new ConnectorAuthError('quickbooks', 401, 'QuickBooks token refresh failed');
  }
  await saveConnectorTokens(client, {
    nonprofitId,
    provider: 'quickbooks',
    connectorId,
    accessToken: freshAccess,
    refreshToken: typeof refreshed.refresh_token === 'string' ? refreshed.refresh_token : null,
    expiresIn: typeof refreshed.expires_in === 'number' ? refreshed.expires_in : 3600,
    extra: tokens.extra,
  });
  return { baseUrl, accessToken: freshAccess };
}

async function loadExistingOverlays(
  client: SupabaseClient,
  table: 'chart_of_accounts' | 'financial_transactions',
  nonprofitId: string,
  externalIds: string[],
): Promise<Map<string, Record<string, unknown>>> {
  const out = new Map<string, Record<string, unknown>>();
  if (!externalIds.length) return out;
  try {
    const { data } = await client
      .from(table)
      .select('external_id, raw_data')
      .eq('nonprofit_id', nonprofitId)
      .eq('source', 'quickbooks')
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

async function loadAccountClassificationMap(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<AccountClassificationMap> {
  const map: AccountClassificationMap = new Map();
  try {
    const { data } = await client
      .from('chart_of_accounts')
      .select('external_id, name, function_type, fund_type')
      .eq('nonprofit_id', nonprofitId)
      .eq('source', 'quickbooks');
    for (const raw of Array.isArray(data) ? data : []) {
      const r = asObj(raw);
      const ext = typeof r.external_id === 'string' ? r.external_id : '';
      if (!ext) continue;
      const fn = r.function_type;
      const fund = r.fund_type;
      const cls: AccountClassification = {
        functionType: fn === 'program' || fn === 'management' || fn === 'fundraising' ? fn : null,
        fundType: fund === 'restricted' ? 'restricted' : 'unrestricted',
        accountName: typeof r.name === 'string' && r.name ? r.name : 'Account',
      };
      map.set(ext, cls);
    }
  } catch {
    /* Empty classification map falls back cleanly to heuristic in transactionRows. */
  }
  return map;
}

function emptyDocLists(): QuickBooksDocumentLists {
  return { purchases: [], bills: [], invoices: [], deposits: [], journals: [] };
}

function singleDocLists(
  endpoint: Exclude<QuickBooksEndpoint, 'accounts'>,
  doc: QuickBooksDocument,
): QuickBooksDocumentLists {
  const lists = emptyDocLists();
  if (endpoint === 'purchases') lists.purchases.push(doc);
  else if (endpoint === 'bills') lists.bills.push(doc);
  else if (endpoint === 'invoices') lists.invoices.push(doc);
  else if (endpoint === 'deposits') lists.deposits.push(doc);
  else lists.journals.push(doc);
  return lists;
}

export function createQuickBooksSliceSource(
  client: SupabaseClient,
  deps: QuickBooksSliceDeps = {},
): ChunkedConnectorSliceSource {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const maxInlineWaitMs = deps.maxInlineWaitMs ?? 5_000;

  return {
    provider: 'quickbooks',

    async processPage(input: ChunkedSlicePageInput): Promise<ChunkedSlicePageOutcome> {
      const { nonprofitId, connectorId, runId, cursor, nowIso, signal } = input;
      if (signal.aborted) throw new Error('QuickBooks import slice ran out of time');

      const endpointIndex = cursor.endpointIndex ?? 0;
      const endpoint = (cursor.endpointKey ?? QB_SLICE_ENDPOINTS[endpointIndex]) as
        QuickBooksEndpoint | undefined;
      if (!endpoint || !QB_SLICE_ENDPOINTS.includes(endpoint)) {
        return { nextCursor: null, countsDelta: {}, quarantined: [] };
      }

      let authCalls = 0;
      let resolvedBaseUrl = '';
      const firstAuth = deps.resolveAuth
        ? await deps.resolveAuth(nonprofitId, connectorId)
        : await resolveLiveQuickBooksAuth(client, nonprofitId, connectorId, false);
      resolvedBaseUrl = firstAuth.baseUrl;

      const authorize: Authorize = async () => {
        authCalls += 1;
        if (authCalls === 1) return { Authorization: `Bearer ${firstAuth.accessToken}` };
        const refreshed = deps.resolveAuth
          ? await deps.resolveAuth(nonprofitId, connectorId)
          : await resolveLiveQuickBooksAuth(client, nonprofitId, connectorId, true);
        return { Authorization: `Bearer ${refreshed.accessToken}` };
      };

      const runtimeDeps: RuntimeDeps = {
        ...(deps.request ? { request: deps.request } : {}),
        sleep,
        now,
      };

      let pageResult;
      try {
        pageResult = await fetchQuickBooksQueryPage({
          endpoint,
          baseUrl: resolvedBaseUrl,
          authorize,
          state: { index: cursor.page, taken: cursor.taken ?? 0 },
          deps: runtimeDeps,
          maxInlineWaitMs,
          onRateLimitExceedsSlice: (ms) => new RateLimitRetryError('quickbooks', ms),
        });
      } catch (err) {
        if (err instanceof RateLimitRetryError || err instanceof ConnectorAuthError) throw err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/\b(?:401|403)\b/.test(msg)) {
          throw new ConnectorAuthError('quickbooks', msg.includes('403') ? 403 : 401, msg);
        }
        throw err;
      }

      const quarantined: QuarantinedRecord[] = [];
      let countsDelta: ChunkedSlicePageOutcome['countsDelta'] = {};
      let amountDelta = 0;

      if (endpoint === 'accounts') {
        const validAccounts: QuickBooksAccount[] = [];
        for (let i = 0; i < pageResult.records.length; i += 1) {
          const rec = pageResult.records[i] as QuickBooksAccount;
          if (!rec?.Id) {
            quarantined.push({
              external_id: `qb_account_${i}`,
              phase: 'accounts',
              message: 'QuickBooks Account missing Id',
            });
            continue;
          }
          validAccounts.push(rec);
        }
        if (validAccounts.length > 0) {
          const { rows } = chartOfAccountsRows({
            nonprofitId,
            connectorId,
            runId,
            accounts: validAccounts,
          });
          const overlays = await loadExistingOverlays(
            client,
            'chart_of_accounts',
            nonprofitId,
            rows.map((r) => String(r.external_id ?? '')),
          );
          const mergedRows = rows.map((r) => ({
            ...r,
            raw_data: mergeMindlightOverlays(r.raw_data, overlays.get(String(r.external_id ?? ''))),
          }));
          const acctConflict = { onConflict: 'nonprofit_id, source, external_id' };
          const { error } = await client.from('chart_of_accounts').upsert(mergedRows, acctConflict);
          if (error)
            throw new Error(`QuickBooks chart_of_accounts upsert failed: ${error.message}`);
          countsDelta = { accounts: mergedRows.length };
        }
      } else {
        const accountMap = await loadAccountClassificationMap(client, nonprofitId);
        const batchRows: Record<string, unknown>[] = [];
        for (let i = 0; i < pageResult.records.length; i += 1) {
          const doc = pageResult.records[i] as QuickBooksDocument;
          if (!doc?.Id) {
            quarantined.push({
              external_id: `qb_${endpoint}_${i}`,
              phase: endpoint,
              message: `QuickBooks ${endpoint} document missing Id`,
            });
            continue;
          }
          try {
            const built = transactionRows({
              nonprofitId,
              connectorId,
              runId,
              now: nowIso,
              data: singleDocLists(endpoint, doc),
              accountMap,
            });
            for (const row of built) {
              const amt = Number(row.amount ?? 0);
              if (Number.isFinite(amt)) amountDelta += Math.abs(amt);
              batchRows.push(row);
            }
          } catch (err) {
            quarantined.push({
              external_id: String(doc.Id),
              phase: endpoint,
              message: err instanceof Error ? err.message : String(err),
            });
          }
        }
        if (batchRows.length > 0) {
          const overlays = await loadExistingOverlays(
            client,
            'financial_transactions',
            nonprofitId,
            batchRows.map((r) => String(r.external_id ?? '')),
          );
          const mergedTx = batchRows.map((r) => ({
            ...r,
            raw_data: mergeMindlightOverlays(r.raw_data, overlays.get(String(r.external_id ?? ''))),
          }));
          const txConflict = { onConflict: 'nonprofit_id, source, external_id' };
          const { error } = await client
            .from('financial_transactions')
            .upsert(mergedTx, txConflict);
          if (error) {
            throw new Error(`QuickBooks financial_transactions upsert failed: ${error.message}`);
          }
          countsDelta = { transactions: mergedTx.length };
        }
      }

      let nextCursor: ImportCursor | null = null;
      if (pageResult.nextState) {
        nextCursor = {
          phase: endpoint === 'accounts' ? 'accounts' : 'transactions',
          endpointIndex,
          endpointKey: endpoint,
          page: pageResult.nextState.index,
          taken: pageResult.nextState.taken,
          cursor: null,
        };
      } else if (endpointIndex + 1 < QB_SLICE_ENDPOINTS.length) {
        const nextEndpoint = QB_SLICE_ENDPOINTS[endpointIndex + 1];
        nextCursor = {
          phase: nextEndpoint === 'accounts' ? 'accounts' : 'transactions',
          endpointIndex: endpointIndex + 1,
          endpointKey: nextEndpoint,
          page: 0,
          taken: 0,
          cursor: null,
        };
      } else {
        await client
          .from('integration_connectors')
          .update({ cursor: { last_updated: nowIso }, updated_at: nowIso })
          .eq('id', connectorId)
          .eq('nonprofit_id', nonprofitId);
        try {
          await client
            .from('qb_connections')
            .update({ last_synced_at: nowIso, sync_error: null, updated_at: nowIso })
            .eq('nonprofit_id', nonprofitId)
            .eq('is_active', true);
        } catch {
          /* Best-effort legacy qb_connections mirror. */
        }
      }

      return { nextCursor, countsDelta, amountDelta, quarantined };
    },
  };
}
