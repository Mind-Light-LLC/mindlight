/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { normalizePlaidTransaction, PLAID_CURRENCY_MAPPING } from '../plaid/transactionSync.ts';
import { sourceCurrencyFields, sourceMajorAmount } from '../finance/sourceCurrency.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import {
  fingerprintAccounts,
  findDuplicateItem,
  linkProductConfig,
  linkRedirectConfig,
  plaidConnectionPatchAfterRemove,
  removeItem,
  type ExistingItem,
} from '../plaid/itemLifecycle.ts';
import {
  PlaidSyncError,
  walkPlaidTransactionsSync,
  type PlaidSyncPage,
  type PlaidSyncWalkResult,
} from '../plaid/transactionsSyncWalk.ts';
// The shared retry policy, named here rather than defaulted inside the walk, so
// this adapter's delegation of the 429 rule to the connector runtime is visible
// at the import rather than buried two files away. K4: paging and retry live
// once, and no connector re-solves them.
import { DEFAULT_RETRY } from '../connectors/runtime/retry.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';

type PlaidAccountSnapshot = {
  account_id: string;
  name: string;
  official_name?: string | null;
  type?: string;
  subtype?: string | null;
  mask?: string | null;
  balances?: Record<string, unknown>;
};

/**
 * One walk as sync-run warnings, so an incomplete sync never reports clean
 * success. Truncation and retries are surfaced, not swallowed.
 */
function syncWarnings(walk: PlaidSyncWalkResult): string[] {
  const warnings: string[] = [];
  if (walk.truncated && walk.truncationReason) {
    warnings.push(
      `transactions: ${walk.truncationReason}. This sync is INCOMPLETE; run it again to continue.`,
    );
  }
  if (walk.retries.length > 0) {
    warnings.push(
      `transactions: ${walk.retries.length} retried request(s): ${walk.retries.join('; ')}`,
    );
  }
  return warnings;
}

/**
 * PlaidAdapter: Implementation of the Plaid Financial connector.
 * Handles Link Token creation, Public Token exchange, and Transaction sync.
 *
 * The transaction walk lives in `../plaid/transactionsSyncWalk.ts` and reuses
 * the connector runtime's pure retry decisions. Plaid is not executed by
 * `SpecDrivenAdapter`: its cursor and its credentials both ride in a POST body,
 * and one response carries three lists plus a deletion instruction, none of
 * which a `PageSpec` can describe. `connectors/specs/plaid.ts` records that in
 * full.
 */
export class PlaidAdapter extends BaseAdapter {
  protected override provider = 'plaid' as const;
  protected override category = 'financial' as const;

  private getPlaidConfig() {
    const clientId = Deno.env.get('PLAID_CLIENT_ID');
    const secret = Deno.env.get('PLAID_SECRET');
    const plaidEnv = Deno.env.get('PLAID_ENV') || 'sandbox';

    if (!clientId || !secret) throw new Error('Plaid credentials not configured');

    const baseUrl =
      plaidEnv === 'production'
        ? 'https://production.plaid.com'
        : plaidEnv === 'development'
          ? 'https://development.plaid.com'
          : 'https://sandbox.plaid.com';

    return { clientId, secret, plaidEnv, baseUrl };
  }

  /**
   * Generates a link token for the Plaid Link flow.
   */
  async connect(params: Record<string, any>): Promise<any> {
    const { clientId, secret, baseUrl } = this.getPlaidConfig();
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    // plaid-webhook, NOT plaid-api: plaid-api deploys verify_jwt=true, so a
    // webhook registered there is 401'd at the gateway before any handler runs.
    const webhookUrl = `${supabaseUrl}/functions/v1/plaid-webhook`;

    const response = await fetchNoRedirect(`${baseUrl}/link/token/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        secret,
        user: { client_user_id: this.nonprofitId },
        client_name: 'Mind Light',
        // products only. additional_consented_products is empty.
        ...linkProductConfig(),
        // OAuth institutions need somewhere to hand the user back to.
        ...linkRedirectConfig(Deno.env.get('PLAID_REDIRECT_URI')),
        country_codes: ['US'],
        language: 'en',
        webhook: webhookUrl,
      }),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(`Plaid Link Token Error: ${data.error_message}`);

    return { linkToken: data.link_token, expiration: data.expiration };
  }

  /**
   * Exchanges public token and registers the connection.
   */
  async completeProviderAuth(params: Record<string, any>): Promise<any> {
    const { publicToken, institutionId, institutionName } = params;
    if (!publicToken) throw new Error('publicToken is required');

    const { clientId, secret, baseUrl } = this.getPlaidConfig();

    const exchangeResp = await fetchNoRedirect(`${baseUrl}/item/public_token/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, secret, public_token: publicToken }),
    });

    const exchangeData = await exchangeResp.json();
    if (!exchangeResp.ok)
      throw new Error(exchangeData.error_message || 'Plaid token exchange failed');

    const { access_token, item_id } = exchangeData;

    // Duplicate check BEFORE anything is stored. Plaid bills per Item, so a
    // second link to the same bank is a second bill plus double-counted
    // balances. The comparison needs the new Item's accounts, which only exist
    // after the exchange, so the new Item is created and then removed again if
    // it turns out to be a duplicate.
    const duplicate = await this.findExistingItem(access_token, institutionId);
    if (duplicate) {
      const { clientId, secret, baseUrl } = this.getPlaidConfig();
      await removeItem({ clientId, secret, baseUrl }, access_token);
      return {
        success: false,
        duplicate: true,
        connectionId: duplicate.connectionId,
        institutionName: duplicate.institutionName,
        message: `${duplicate.institutionName || 'That bank'} is already connected. The duplicate link was cancelled so you are not billed twice.`,
      };
    }

    const encryptedToken = await this.encrypt(access_token);

    // Register canonical connector
    // Plaid item access tokens do not expire, so there is no refresh token and
    // no expiry to track. item_id is an account identifier rather than a secret
    // and belongs on account_metadata, which the workspace UI can read.
    const connector = await this.saveOAuthTokens({ access_token });
    await this.supabase
      .from('integration_connectors')
      .update({
        account_metadata: {
          item_id,
          institution_id: institutionId,
          institution_name: institutionName,
        },
      })
      .eq('id', connector.id);

    // Support legacy table
    const { data: legacyConnection, error: legacyConnectionError } = await this.supabase
      .from('plaid_connections')
      .upsert(
        {
          nonprofit_id: this.nonprofitId,
          access_token: encryptedToken,
          item_id,
          institution_id: institutionId || null,
          institution_name: institutionName || null,
          status: 'active',
          last_sync_at: this.now(),
        },
        { onConflict: 'item_id' },
      )
      .select('id')
      .single();

    if (legacyConnectionError) {
      throw legacyConnectionError;
    }

    // Initial account fetch
    await this.fetchAndStoreAccounts(access_token, legacyConnection.id, institutionName);

    return { success: true, connectorId: connector.id, institutionName };
  }

  /**
   * Disconnect, and actually tell Plaid about it.
   *
   * This previously only flipped our own rows, which left the Item live on
   * Plaid's side: we kept being billed for it and the nonprofit's bank
   * connection was never really severed. `/item/remove` is the offboarding step
   * on Plaid's production readiness checklist, and the privacy half of it
   * matters more than the billing half.
   *
   * Local rows are marked revoked even if Plaid refuses, because a user who
   * asked to disconnect must see it disconnected. Any refusal is returned so it
   * can be surfaced and retried rather than silently swallowed.
   */
  async disconnect(): Promise<any> {
    const { clientId, secret, baseUrl } = this.getPlaidConfig();

    const { data: connections } = await this.supabase
      .from('plaid_connections')
      .select('id, access_token')
      .eq('nonprofit_id', this.nonprofitId)
      .neq('status', 'revoked');

    const failures: string[] = [];
    for (const conn of connections ?? []) {
      // No ciphertext means there is nothing left to revoke at Plaid.
      let removed = !conn?.access_token;
      if (conn?.access_token) {
        const token = await this.decrypt(conn.access_token).catch(() => null);
        if (!token) {
          failures.push(`Connection ${conn.id}: stored access token could not be read.`);
        } else {
          const result = await removeItem({ clientId, secret, baseUrl }, token);
          removed = result.removed;
          if (!result.removed && result.reason) {
            failures.push(`Connection ${conn.id}: ${result.reason}`);
          }
        }
      }
      await this.supabase
        .from('plaid_connections')
        .update(plaidConnectionPatchAfterRemove(removed))
        .eq('id', conn.id);
    }

    await this.supabase
      .from('integration_connectors')
      .update({ status: 'disconnected', is_enabled: false, updated_at: this.now() })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider);

    return {
      success: true,
      itemsRemoved: (connections?.length ?? 0) - failures.length,
      // Non-empty means an Item may still be live at Plaid and still billing.
      warnings: failures,
    };
  }

  /**
   * The existing connection this newly exchanged Item duplicates, or null.
   * Compares institution plus account mask, type and subtype, since account ids
   * are Item-scoped and always differ between two separate links.
   */
  private async findExistingItem(
    accessToken: string,
    institutionId: string | null,
  ): Promise<ExistingItem | null> {
    const { clientId, secret, baseUrl } = this.getPlaidConfig();

    const resp = await fetchNoRedirect(`${baseUrl}/accounts/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, secret, access_token: accessToken }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();

    const { data: rows } = await this.supabase
      .from('plaid_connections')
      .select('id, institution_id, institution_name, plaid_accounts(mask, type, subtype)')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('status', 'active');

    const existing: ExistingItem[] = (rows ?? []).map((r: any) => ({
      connectionId: r.id,
      institutionId: r.institution_id ?? null,
      institutionName: r.institution_name ?? null,
      accounts: fingerprintAccounts(r.plaid_accounts),
    }));

    return findDuplicateItem(
      { institutionId: institutionId ?? null, accounts: fingerprintAccounts(data.accounts) },
      existing,
    );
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

  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    return this.fullSync(params);
  }

  async fullSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || connector.status !== 'connected') {
      throw new Error('Active Plaid connector not found');
    }

    const credentials = await this.loadOAuthTokens();
    const accessToken = credentials?.accessToken;
    if (!accessToken) throw new Error('Plaid access token missing; reconnect required');
    const { clientId, secret, baseUrl } = this.getPlaidConfig();
    const run = await this.startSyncRun('full', PLAID_CURRENCY_MAPPING);

    try {
      // The sync cursor is not a credential; integration_connectors.cursor is the
      // column that already exists for exactly this. The walk owns the loop,
      // honours Retry-After on 429, and REPORTS a ceiling rather than stopping
      // at ten thousand records and calling it success, which is what the loop
      // this replaced did.
      const walk = await walkPlaidTransactionsSync({
        cursor: connector.cursor?.sync_cursor || '',
        policy: DEFAULT_RETRY,
        requestPage: (cursor) =>
          fetchNoRedirect(`${baseUrl}/transactions/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_id: clientId,
              secret,
              access_token: accessToken,
              // Omitted rather than sent empty on a first sync, matching
              // `../plaid/transactionSync.ts`, which is the path Plaid's own
              // webhook drives. An empty cursor is not the same request as no
              // cursor for every Plaid environment.
              ...(cursor ? { cursor } : {}),
              options: { include_personal_finance_category: true },
            }),
          }),
        onPage: (page) => this.persistSyncPage(page, connector),
      });

      await this.recordSyncCursor(connector, walk.cursor);

      const result: ConnectorSyncResult = {
        sourceFields: PLAID_CURRENCY_MAPPING.sourceFields,
        mappedFields: PLAID_CURRENCY_MAPPING.mappedFields,
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { transactions: walk.added + walk.modified },
        cursor: { sync_cursor: walk.cursor },
        warnings: syncWarnings(walk),
      };

      await this.completeSyncRun(run.id, result);

      return result;
    } catch (err: any) {
      // Plaid's own code travels with the failure so the run says WHY: an
      // ITEM_LOGIN_REQUIRED is a re-link, not a retry.
      const message =
        err instanceof PlaidSyncError && err.errorCode
          ? `${err.errorCode}: ${err.message}`
          : err.message;
      await this.failSyncRun(run.id, message);
      throw err;
    }
  }

  /**
   * Persist one page of the delta feed.
   *
   * Throws rather than counting a write that failed, because the walk only
   * advances its cursor after this resolves: a swallowed upsert error would
   * move the watermark past rows that were never stored, and Plaid never offers
   * them again. The retired loop ignored the upsert result entirely.
   */
  private async persistSyncPage(page: PlaidSyncPage, connector: any): Promise<void> {
    const institutionName = connector.account_metadata?.institution_name ?? null;

    const upsert = async (batch: unknown[], label: string) => {
      if (batch.length === 0) return;
      const rows = batch.map((t: any) =>
        this.normalizeTransaction(t, connector.id, institutionName),
      );
      const { error } = await this.supabase
        .from('financial_transactions')
        .upsert(rows, { onConflict: 'nonprofit_id, source, external_id' });
      if (error) throw new Error(`Plaid ${label} upsert failed: ${error.message}`);
    };

    await upsert(page.added, 'added');
    await upsert(page.modified, 'modified');

    if (page.removed.length > 0) {
      const removedIds = page.removed.map((t: any) => t.transaction_id);
      const { error } = await this.supabase
        .from('financial_transactions')
        .update({ status: 'void' })
        // Scoped to this organization. Without it the void reaches every row
        // carrying that external id whoever owns it, which is a cross-tenant
        // write that happened to be safe only because Plaid transaction ids are
        // globally unique. `../plaid/transactionSync.ts` already scoped it.
        .eq('nonprofit_id', this.nonprofitId)
        .eq('source', 'plaid')
        .in('external_id', removedIds);
      if (error) throw new Error(`Plaid removed-transaction void failed: ${error.message}`);
    }
  }

  /** Store the watermark on both the canonical connector row and the legacy one. */
  private async recordSyncCursor(connector: any, cursor: string): Promise<void> {
    await this.supabase
      .from('integration_connectors')
      .update({
        cursor: { ...(connector.cursor || {}), sync_cursor: cursor },
        updated_at: this.now(),
      })
      .eq('id', connector.id);

    const itemId = connector.account_metadata?.item_id;
    if (!itemId) return;

    await this.supabase
      .from('plaid_connections')
      .update({
        sync_cursor: cursor,
        transactions_last_synced_at: this.now(),
        last_sync_at: this.now(),
        error_code: null,
        error_message: null,
      })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('item_id', itemId);
  }

  private normalizeTransaction(
    txn: Record<string, unknown>,
    connectorId: string,
    institutionName: string | null,
  ) {
    return {
      ...normalizePlaidTransaction(txn, this.nonprofitId, connectorId, institutionName),
      source_updated_at: this.now(),
    };
  }

  private async fetchAndStoreAccounts(
    accessToken: string,
    plaidConnectionId: string,
    institutionName: string | null,
  ) {
    const { clientId, secret, baseUrl } = this.getPlaidConfig();
    const resp = await fetchNoRedirect(`${baseUrl}/accounts/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, secret, access_token: accessToken }),
    });
    const data = await resp.json();
    if (!resp.ok || !Array.isArray(data?.accounts)) {
      throw new Error(`Plaid accounts could not be read: ${resp.status}`);
    }
    const accounts = data.accounts.map((acct: PlaidAccountSnapshot) => ({
      plaid_connection_id: plaidConnectionId,
      nonprofit_id: this.nonprofitId,
      account_id: acct.account_id,
      name: acct.name,
      official_name: acct.official_name,
      type: acct.type,
      subtype: acct.subtype,
      mask: acct.mask,
      balance_available:
        acct.balances?.available == null ? null : sourceMajorAmount(acct.balances.available, 15),
      iso_currency_code: sourceCurrencyFields(
        acct.balances?.iso_currency_code,
        'balances.iso_currency_code',
      ).currency,
      balance_current:
        acct.balances?.current == null ? null : sourceMajorAmount(acct.balances.current, 15),
      balance_limit:
        acct.balances?.limit == null ? null : sourceMajorAmount(acct.balances.limit, 15),
      last_balance_update: this.now(),
    }));

    if (accounts.length > 0) {
      const { error: accountError } = await this.supabase.from('plaid_accounts').upsert(accounts, {
        onConflict: 'plaid_connection_id,account_id',
      });
      if (accountError)
        throw new Error(`Plaid accounts could not be stored: ${accountError.message}`);
    }

    const { error: stampError } = await this.supabase
      .from('plaid_connections')
      .update({ last_sync_at: this.now(), error_code: null, error_message: null })
      .eq('id', plaidConnectionId);
    if (stampError)
      throw new Error(`Plaid account sync timestamp could not be stored: ${stampError.message}`);
  }
}
