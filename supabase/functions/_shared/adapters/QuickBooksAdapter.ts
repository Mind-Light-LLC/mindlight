/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import {
  BOOK_CURRENCY_MAPPING,
  type QuickBooksDocumentLists,
  transactionRows,
} from './quickbooks/transactionRows.ts';
import {
  applyFinancialTransactionOverlays,
  loadExistingFinancialTransactionOverlays,
} from './quickbooks/financialTransactionOverlays.ts';
import { chartOfAccountsRows, type AccountClassificationMap } from './quickbooks/accountRows.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import type { ConnectorWriteExternalRef, ConnectorWritePlan } from '../connectorWriteContract.ts';
import { postQuickBooksBill } from './quickbooks/billWrite.ts';
import { indexCdcResponse, qbCdcUrl, summarizeCdc } from './quickbooks/cdc.ts';
import { readQuickBooksCompanyName } from './quickbooks/companyInfo.ts';
import { quickbooksApiBaseUrl, quickbooksEnv } from './quickbooks/environment.ts';
import { QB_TRANSACTION_ENDPOINTS, summarizeWalks } from './quickbooks/fullSyncWalks.ts';
import {
  exchangeQuickBooksCode,
  exchangeQuickBooksRefreshToken,
  quickBooksConsentUrl,
  quickBooksRedirectUri,
  revokeQuickBooksToken,
} from './quickbooks/oauth.ts';
import { deleteConnectorTokens, loadConnectorTokens } from '../connectorCredentials.ts';
import { resolveOAuthStateSecret, signOAuthState, verifyOAuthState } from './oauthState.ts';
import {
  TRIAL_BALANCE_MAPPING,
  readQuickBooksTrialBalance,
} from './quickbooks/trialBalanceReport.ts';
import {
  syncTrialBalance,
  type TrialBalancePeriod,
  type TrialBalanceSyncResult,
} from './quickbooks/trialBalanceSync.ts';
import {
  quickBooksJson,
  walkQuickBooksQuery,
  type QuickBooksEndpoint,
} from './quickbooks/queryWalk.ts';
// Imported here rather than only inside the walker so this adapter's delegation
// of the 429 rule to the connector runtime is visible at the import, exactly as
// `PlaidAdapter` does it. K4: paging and retry live once, and no connector
// re-solves them.
import { DEFAULT_RETRY } from '../connectors/runtime/retry.ts';
import { SYNCABLE_CONNECTOR_STATUSES } from '../connectorPlatform.ts';
import type { Authorize, RuntimeDeps } from '../connectors/runtime/restApiKey.ts';

/** Real clock and timer. The runtime's tests inject stubs; production never should. */
const runtimeDeps: RuntimeDeps = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/**
 * Statuses a sync may run from: the shared set, which every adapter now reads
 * through `BaseAdapter.requireSyncableConnector`. This adapter had the rule first
 * (one failed run used to lock a connector out of every later sync); the set
 * moved to `connectorPlatform.ts` so the other twelve could share it. 'failed'
 * is no longer listed because `finalizeSyncRun` no longer writes it: the live
 * check constraint never allowed it, and a run with errors now lands as 'error'.
 */
const QB_SYNCABLE_STATUSES = SYNCABLE_CONNECTOR_STATUSES;

/**
 * QuickBooksAdapter: Implementation of the QuickBooks Financial connector.
 * Handles OAuth2 authentication, token management, and comprehensive transaction extraction.
 *
 * Fetching is driven by `specs/quickbooks.ts` and executed by
 * `quickbooks/queryWalk.ts`: a full `STARTPOSITION`/`MAXRESULTS` walk per
 * object, honouring Intuit's `Retry-After` on a 429, backing off on a transient
 * 5xx, and re-authorizing once on a 401. Before this, `fullSync` issued six
 * one-shot queries with no `STARTPOSITION` anywhere and no loop, so an
 * organization with more than 500 purchases synced its 500 most recent ones and
 * reported success, and a rate limit failed the whole sync.
 *
 * The spec declares NO canonical entity, and the reason is on the spec: this is
 * an accounting system, `CANONICAL_SCHEMA_SPEC` has no ledger object, and the
 * nearest entity (`gift`) would file a bank deposit as a donation. The rows go
 * to `chart_of_accounts` and `financial_transactions`, as they always have.
 *
 * Everything that needs no adapter state lives in `quickbooks/`: the row
 * mapping, the Intuit requests, and the shaping of walk and CDC results. This
 * class keeps the tokens, the database writes and the sync runs.
 */
export class QuickBooksAdapter extends BaseAdapter {
  protected override provider = 'quickbooks' as const;
  protected override category = 'financial' as const;

  /**
   * Generates the OAuth2 authorization URL.
   */
  async connect(params: Record<string, any>): Promise<any> {
    const { returnUrl } = params;
    const clientId = Deno.env.get('QUICKBOOKS_CLIENT_ID');
    const redirectUri = quickBooksRedirectUri();

    if (!clientId) throw new Error('QuickBooks Client ID not configured');

    // Sign the state so the unauthenticated callback can prove we minted it and
    // cannot be tricked into binding this connector to another workspace.
    const stateSecret = resolveOAuthStateSecret();
    if (!stateSecret) throw new Error('QuickBooks OAuth state secret not configured');
    const state = await signOAuthState(stateSecret, {
      nonprofitId: this.nonprofitId,
      returnUrl: returnUrl || '/dashboard',
    });

    return { url: quickBooksConsentUrl(clientId, redirectUri, state) };
  }

  /**
   * Completes the OAuth flow and exchanges the code for permanent tokens.
   */
  async completeProviderAuth(params: Record<string, any>): Promise<any> {
    const { code, realmId, state } = params;
    if (!code || !realmId)
      throw new Error('QuickBooks authorization code and realmId are required');

    // Verify the signed state BEFORE trusting nonprofit_id. This callback is not
    // authenticated by a user JWT, so an unsigned/forged state would let an
    // attacker bind their QuickBooks realm to a workspace they do not own.
    const verifiedState = await verifyOAuthState(resolveOAuthStateSecret(), state);
    if (!verifiedState.valid) {
      throw new Error('Invalid or expired QuickBooks OAuth state');
    }
    if (verifiedState.nonprofitId !== this.nonprofitId) {
      throw new Error('QuickBooks OAuth state does not match the connecting workspace');
    }

    const tokens = await exchangeQuickBooksCode(code);

    // realm_id is the company file identifier, not a secret, and account_metadata
    // already carries it for the workspace UI. The credential row holds only tokens.
    const connector = await this.saveOAuthTokens(tokens);
    await this.supabase
      .from('integration_connectors')
      .update({
        account_metadata: {
          realm_id: realmId,
          // Stamped on the connector so a workspace's rows carry which Intuit
          // environment produced them. Sandbox and production data must never be
          // mistaken for each other after the fact.
          environment: quickbooksEnv(),
        },
      })
      .eq('id', connector.id);

    const encryptedAccess = await this.encrypt(tokens.access_token);
    const encryptedRefresh = await this.encrypt(tokens.refresh_token);

    // Best-effort company name so the Integrations UI can say WHICH company
    // file is connected. qb_connections.company_name was read by three status
    // surfaces and written by nothing before this.
    const companyName = await readQuickBooksCompanyName({
      baseUrl: quickbooksApiBaseUrl(),
      realmId,
      accessToken: tokens.access_token,
    });
    if (companyName) {
      await this.supabase
        .from('integration_connectors')
        .update({
          account_metadata: {
            realm_id: realmId,
            environment: quickbooksEnv(),
            company_name: companyName,
          },
        })
        .eq('id', connector.id);
    }

    // Support legacy table for backward compatibility during transition
    await this.supabase.from('qb_connections').upsert(
      {
        nonprofit_id: this.nonprofitId,
        realm_id: realmId,
        company_name: companyName,
        environment: quickbooksEnv(),
        access_token: encryptedAccess,
        refresh_token: encryptedRefresh,
        token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
        is_active: true,
      },
      { onConflict: 'nonprofit_id, realm_id' },
    );

    return {
      success: true,
      connectorId: connector.id,
      return_url: verifiedState.returnUrl || '/dashboard',
    };
  }

  async disconnect(): Promise<any> {
    const stored = await loadConnectorTokens(this.supabase, this.nonprofitId, this.provider);
    const token = stored?.refreshToken || stored?.accessToken || '';
    const revoke = token ? await revokeQuickBooksToken(token) : { revoked: true, status: 0 };
    // Keep the ciphertext when Intuit did not accept the revoke. A retry still
    // has the refresh token. A settled revoke (or no token at all) deletes it.
    if (!revoke.revoked) {
      return { success: false, revoked: false, deleted: false, status: revoke.status };
    }
    await Promise.all([
      this.supabase
        .from('integration_connectors')
        .update({ status: 'disconnected', is_enabled: false, updated_at: this.now() })
        .eq('nonprofit_id', this.nonprofitId)
        .eq('provider', this.provider),
      this.supabase.from('qb_connections').delete().eq('nonprofit_id', this.nonprofitId),
      deleteConnectorTokens(this.supabase, this.nonprofitId, this.provider),
    ]);
    return { success: true, revoked: true, deleted: true, status: revoke.status };
  }

  async getStatus(): Promise<any> {
    const { data: conn } = await this.supabase
      .from('integration_connectors')
      .select('*')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .single();
    return conn;
  }

  /**
   * Write-out: issue the bill described by an already governed plan. Governance
   * ran in `connectorWriteDispatch`; this resolves the token and the environment
   * base URL and hands the envelope to `postQuickBooksBill`.
   */
  async writeRecord(
    plan: ConnectorWritePlan,
    connector: Record<string, any>,
  ): Promise<ConnectorWriteExternalRef> {
    if (!plan.envelope) throw new Error('QuickBooks write plan carried no request envelope');
    const accessToken = await this.getValidAccessToken(connector);
    return await postQuickBooksBill({
      baseUrl: quickbooksApiBaseUrl(),
      accessToken,
      envelope: plan.envelope,
    });
  }

  /**
   * Incremental sync via QuickBooks Change Data Capture (CDC). Reads the
   * `last_updated` watermark persisted in integration_connectors.cursor and asks
   * QuickBooks for only the entities changed since then, instead of re-pulling
   * everything. Falls back to a full sync the first time (no cursor yet).
   */
  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || !QB_SYNCABLE_STATUSES.has(connector.status)) {
      throw new Error('Active QuickBooks connector not found');
    }

    const since = connector.cursor?.last_updated as string | undefined;
    // No watermark yet -> there is nothing to be incremental against. Do a full
    // sync, which establishes the cursor for the next incremental run.
    if (!since) {
      return this.fullSync(params);
    }

    const realmId = connector.account_metadata.realm_id;
    const baseUrl = quickbooksApiBaseUrl();
    const run = await this.startSyncRun('incremental', BOOK_CURRENCY_MAPPING);

    try {
      // One CDC round trip covers every entity we ingest (`qbCdcUrl` says which,
      // and why Payment is not one of them).
      //
      // CDC is NOT declared as a spec endpoint and is not walked: one response
      // carries six entity lists keyed by name, which `itemsPath` cannot
      // address, the same shape that keeps Plaid's three-list sync response out
      // of the shared runtime. It does get the half of this retrofit it can
      // have: `quickBooksJson` applies the shared 429 rule and the single
      // re-authorize, where the shipped call turned any non-2xx, a rate limit
      // included, into a failed sync.
      const cdcRead = await quickBooksJson({
        url: qbCdcUrl(baseUrl, realmId, since),
        authorize: this.oauthHeaders(),
        deps: runtimeDeps,
        policy: DEFAULT_RETRY,
      });

      const byEntity = indexCdcResponse(cdcRead.body);
      const accountMap = await this.syncChartOfAccounts(
        run.id,
        connector.id,
        byEntity.Account || [],
      );
      const { consolidated, warnings } = summarizeCdc(byEntity, cdcRead.retries);

      const stats = await this.processSyncData(run.id, connector.id, consolidated, accountMap);

      const result: ConnectorSyncResult = {
        sourceFields: BOOK_CURRENCY_MAPPING.sourceFields,
        mappedFields: BOOK_CURRENCY_MAPPING.mappedFields,
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { transactions: stats.transactionsSynced, accounts: accountMap.size },
        ...(warnings.length > 0 ? { warnings } : {}),
        // Advance the watermark to now so the next incremental run only sees
        // changes after this sync. QuickBooks CDC is exclusive on changedSince.
        cursor: { last_updated: this.now() },
      };

      await this.completeSyncRun(run.id, result);
      await this.stampLegacyConnection({ last_synced_at: this.now(), sync_error: null });
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      await this.stampLegacyConnection({ sync_error: err.message });
      throw err;
    }
  }

  async fullSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || !QB_SYNCABLE_STATUSES.has(connector.status)) {
      throw new Error('Active QuickBooks connector not found');
    }

    const run = await this.startSyncRun('full', BOOK_CURRENCY_MAPPING);

    const realmId = connector.account_metadata.realm_id;
    const baseUrl = `${quickbooksApiBaseUrl()}/v3/company/${realmId}`;

    try {
      // One authorize closure per walk: each owns its own single re-auth rather
      // than sharing one budget across six. Same shape as HubSpot's.
      const walk = (endpoint: QuickBooksEndpoint) =>
        walkQuickBooksQuery({
          endpoint,
          baseUrl,
          authorize: this.oauthHeaders(),
          deps: runtimeDeps,
          policy: DEFAULT_RETRY,
        });

      // Sync the Chart of Accounts first so transactions can be functionally
      // classified against it in the same run.
      const accounts = await walk('accounts');
      const accountMap = await this.syncChartOfAccounts(run.id, connector.id, accounts.records);

      // Fetch all transaction types. Payment is deliberately absent: a customer
      // Payment settles an Invoice we already record as income, so ingesting
      // both double-counts revenue. Deposits carry the cash arrival.
      const [purchases, bills, invoices, deposits, journals] = await Promise.all(
        QB_TRANSACTION_ENDPOINTS.map(walk),
      );
      const walks = { accounts, purchases, bills, invoices, deposits, journals };
      const { consolidated, warnings, sourceTotals } = summarizeWalks(walks);

      const stats = await this.processSyncData(run.id, connector.id, consolidated, accountMap);

      const result: ConnectorSyncResult = {
        sourceFields: BOOK_CURRENCY_MAPPING.sourceFields,
        mappedFields: BOOK_CURRENCY_MAPPING.mappedFields,
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: {
          transactions: stats.transactionsSynced,
          accounts: accountMap.size,
        },
        sourceTotals,
        ...(warnings.length > 0 ? { warnings } : {}),
        // Establish the CDC watermark so subsequent incrementalSync() calls only
        // pull entities changed after this full sync.
        cursor: { last_updated: this.now() },
      };

      await this.completeSyncRun(run.id, result);
      await this.stampLegacyConnection({ last_synced_at: this.now(), sync_error: null });

      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      await this.stampLegacyConnection({ sync_error: err.message });
      throw err;
    }
  }

  /**
   * Mirror sync outcomes onto the legacy qb_connections row. Three status
   * surfaces (integrations API, loadConnectorStatus, world-model capabilities)
   * fall back to this table, and until 2026-08-17 nothing ever wrote
   * last_synced_at or sync_error, so QuickBooks read as "connected, never
   * synced" forever on the legacy path. Best-effort: telemetry must not fail
   * a sync that already landed its rows.
   */
  private async stampLegacyConnection(fields: Record<string, unknown>): Promise<void> {
    try {
      await this.supabase
        .from('qb_connections')
        .update({ ...fields, updated_at: this.now() })
        .eq('nonprofit_id', this.nonprofitId)
        .eq('is_active', true);
    } catch (err) {
      console.error('[QuickBooksAdapter] legacy stamp failed:', (err as Error).message);
    }
  }

  /**
   * Pull one period's trial balance and store it against a fiscal period.
   *
   * This is the input the statement engine derives Financial Position,
   * Activities, and Functional Expenses from. It reads the ledger the org
   * already keeps rather than reconstructing one from transaction documents:
   * the TrialBalance report is account-level debits and credits, already
   * balanced and already reconciled by their bookkeeper.
   *
   * Deliberately separate from fullSync(). A trial balance is pulled per period
   * on a close cadence, not on every transaction sync.
   */
  async syncTrialBalancePeriod(period: TrialBalancePeriod): Promise<TrialBalanceSyncResult> {
    const connector = await this.getStatus();
    if (!connector || connector.status !== 'connected') {
      throw new Error('Active QuickBooks connector not found');
    }

    const accessToken = await this.getValidAccessToken(connector);
    const realmId = connector.account_metadata.realm_id;
    const baseUrl = quickbooksApiBaseUrl();

    const run = await this.startSyncRun('full', TRIAL_BALANCE_MAPPING);

    try {
      const result = await syncTrialBalance(
        {
          supabase: this.supabase,
          nonprofitId: this.nonprofitId,
          connectorId: connector.id,
          runId: run.id,
          now: () => this.now(),
          fetchReport: (p) => readQuickBooksTrialBalance({ baseUrl, realmId, accessToken }, p),
        },
        period,
      );

      await this.completeSyncRun(run.id, {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { trial_balance_lines: result.linesUpserted },
        // The gaps are the point. A run that stored an unbalanced trial balance
        // is not a clean run, and the sync record has to say so.
        warnings: result.gaps,
      });

      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  private async getValidAccessToken(_connector: any): Promise<string> {
    return await this.withFreshAccessToken((refreshToken) =>
      this.exchangeRefreshToken(refreshToken),
    );
  }

  /**
   * Exchange the stored refresh token for a new access token.
   *
   * Extracted from `getValidAccessToken` so `forceRefresh` can reach it without
   * a second copy. Intuit ROTATES the refresh token on every exchange, so the
   * persist that `withFreshAccessToken` and `saveOAuthTokens` do around this is
   * load-bearing rather than housekeeping. The request itself is
   * `exchangeQuickBooksRefreshToken` (quickbooks/oauth.ts).
   */
  private async exchangeRefreshToken(refreshToken: string): Promise<any> {
    return await exchangeQuickBooksRefreshToken(refreshToken);
  }

  /**
   * The walker's `authorize` callback for one walk.
   *
   * The first call takes the stored token while it is still good, which is
   * `withFreshAccessToken`'s whole job. A LATER call only ever happens because
   * Intuit answered 401, and at that point the stored token is dead whatever its
   * recorded expiry says, so returning it again would guarantee the second 401
   * and turn the re-auth into ceremony. The second call therefore refreshes
   * unconditionally. Same shape as `HubSpotAdapter.oauthHeaders` and
   * `BlackbaudSkyAdapter.oauthHeaders`, which is the seam this was proven on.
   */
  private oauthHeaders(): Authorize {
    let calls = 0;
    return async () => {
      calls += 1;
      const token = calls === 1 ? await this.getValidAccessToken(null) : await this.forceRefresh();
      return { Authorization: `Bearer ${token}` };
    };
  }

  /** Exchange the refresh token and persist, ignoring the stored expiry. */
  private async forceRefresh(): Promise<string> {
    const tokens = await this.loadOAuthTokens();
    if (!tokens?.refreshToken) {
      throw new Error(
        'QuickBooks rejected the stored access token and no refresh token is stored. ' +
          'The workspace has to authorize the connection again.',
      );
    }
    const refreshed = await this.exchangeRefreshToken(tokens.refreshToken);
    if (!refreshed?.access_token) {
      throw new Error('QuickBooks refresh returned no access token');
    }
    await this.saveOAuthTokens(refreshed);
    return refreshed.access_token;
  }

  private async processSyncData(
    runId: string,
    connectorId: string,
    data: QuickBooksDocumentLists | Record<keyof QuickBooksDocumentLists, unknown[]>,
    accountMap: AccountClassificationMap = new Map(),
  ): Promise<{ transactionsSynced: number }> {
    const builtRows = transactionRows({
      nonprofitId: this.nonprofitId,
      connectorId,
      runId,
      now: this.now(),
      data: data as QuickBooksDocumentLists,
      accountMap,
    });

    if (builtRows.length > 0) {
      const existingRows = await loadExistingFinancialTransactionOverlays(this.supabase, {
        nonprofitId: this.nonprofitId,
        source: this.provider,
        externalIds: builtRows.map((row) => String(row.external_id ?? '')),
      });
      const transactions = applyFinancialTransactionOverlays(builtRows, existingRows);
      const { error } = await this.supabase
        .from('financial_transactions')
        .upsert(transactions, { onConflict: 'nonprofit_id, source, external_id' });
      if (error) throw new Error(`QuickBooks transactions could not be stored: ${error.message}`);
    }

    return {
      transactionsSynced: builtRows.length,
    };
  }

  /**
   * Persist the QuickBooks Chart of Accounts and return a lookup map (QB Account.Id
   * -> derived classification) for functional tagging of transactions in the same run.
   */
  private async syncChartOfAccounts(
    runId: string,
    connectorId: string,
    accounts: any[],
  ): Promise<AccountClassificationMap> {
    if (!accounts || accounts.length === 0) return new Map();

    const { rows, map } = chartOfAccountsRows({
      nonprofitId: this.nonprofitId,
      connectorId,
      runId,
      accounts,
    });

    const { error } = await this.supabase
      .from('chart_of_accounts')
      .upsert(rows, { onConflict: 'nonprofit_id, source, external_id' });
    // Thrown rather than logged. A swallowed error here is precisely how an
    // empty chart of accounts went unnoticed: the classification map below is
    // built in memory, so transactions still came out tagged and nothing
    // downstream could tell that no account row had been stored.
    if (error) {
      throw new Error(`QuickBooks chart of accounts could not be stored: ${error.message}`);
    }

    return map;
  }

  // deriveFunctionType / deriveFundType used to live here; syncChartOfAccounts
  // moved to proposeClassification (mappers/accountClassifier.ts) on 2026-08-04
  // and the private pair kept compiling with zero callers. Removed 2026-08-17.
}
