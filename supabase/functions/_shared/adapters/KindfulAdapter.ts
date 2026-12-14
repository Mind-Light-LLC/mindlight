/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { mapKindfulContact, mapKindfulTransaction } from './mappers/crmMappers.ts';
import {
  aggregateGifts,
  constituentRow,
  donorLookup,
  donorRefForGift,
  giftRow,
  normalizeDonationStatus,
  type RowContext,
} from './mappers/rows.ts';
import { kindfulSpec } from '../connectors/specs/kindful.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const API_BASE = 'https://app.kindful.com/api/v1';

/** Real clock and timer. The runtime's tests inject stubs; production never should. */
const runtimeDeps: RuntimeDeps = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/**
 * One endpoint walk as sync-run warnings, so an incomplete sync never reports
 * clean success. Truncation and retries are surfaced, not swallowed.
 */
function walkWarnings(label: string, walk: FetchAllResult): string[] {
  const warnings: string[] = [];
  if (walk.truncated) {
    warnings.push(
      `${label}: stopped at the page ceiling after ${walk.pages} pages with the vendor still ` +
        'offering more, so this sync is INCOMPLETE and should be resumed from the checkpoint',
    );
  }
  if (walk.retries.length > 0) {
    warnings.push(
      `${label}: ${walk.retries.length} retried request(s): ${walk.retries.join('; ')}`,
    );
  }
  return warnings;
}

/**
 * KindfulAdapter: donor CRM connector using the org's own API token.
 *
 * Kindful has no OAuth app: the org pastes their API token (Settings > API), which
 * we store encrypted per org. No platform secret. Contacts + transactions are
 * normalized by the unit-tested mapKindfulContact / mapKindfulTransaction.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/kindful.ts`: a full walk of Kindful's one-based page/per_page
 * pagination until a short page, honouring Retry-After on 429 and backing off
 * on transient 5xx. This replaced a private loop that already paged but treated
 * ANY non-2xx after the first page as the end of the list, so a rate limit on
 * page three returned two pages and reported success, and a 429 on page one
 * failed the whole sync. It also stopped at its own 500-page cap with no way to
 * say that it had.
 */
export class KindfulAdapter extends BaseAdapter {
  protected override provider = 'kindful' as const;
  protected override category = 'crm' as const;

  /** Connect with the org's own API token; verify it before storing. */
  async connect(params: Record<string, any>): Promise<any> {
    const apiKey = params?.apiKey;
    if (!apiKey) throw new Error('Kindful API token is required');

    const test = await fetchNoRedirect(`${API_BASE}/contacts?page=1&per_page=1`, {
      headers: this.authHeaders(apiKey),
    });
    if (!test.ok) throw new Error(`Kindful API token validation failed: ${test.status}`);

    const connector = await this.saveCredentials({ apiKey }, { auth_type: 'api_key' });
    return { connectorId: connector.id, status: 'connected' };
  }

  async disconnect(): Promise<any> {
    await this.supabase
      .from('integration_connectors')
      .update({ status: 'disconnected', is_enabled: false, updated_at: this.now() })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider);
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

  async fullSync(_params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || connector.status !== 'connected') {
      throw new Error('Active Kindful connector not found');
    }
    const { apiKey } = await this.getCredentials();
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      // Extraction. Full walks over Kindful's one-based page/per_page
      // pagination until a short page, with the runtime honouring Retry-After
      // on 429 and backing off on 5xx. The endpoint paths, paging and items
      // path are declared in the spec rather than built here.
      const headers = this.authHeaders(apiKey);
      const [contactWalk, transactionWalk] = await Promise.all([
        this.walk('contacts', headers),
        this.walk('transactions', headers),
      ]);

      const rawContacts = contactWalk.records as Record<string, any>[];
      const rawTransactions = transactionWalk.records as Record<string, any>[];

      const ctx: RowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        now: this.now(),
      };

      const contacts = rawContacts.map(mapKindfulContact);
      const transactions = rawTransactions.map(mapKindfulTransaction);
      const donors = donorLookup(contacts);
      const byDonor = aggregateGifts(transactions);

      const contactRows = contacts.map((c) =>
        constituentRow(c, ctx, 'kindful', byDonor.get(c.external_id)),
      );
      const giftRows = transactions.map((g) =>
        // Kindful transactions are recorded gifts (money received) -> completed.
        giftRow(
          g,
          ctx,
          'kindful',
          normalizeDonationStatus(undefined, 'completed'),
          donorRefForGift(g, donors),
        ),
      );

      if (contactRows.length > 0) {
        const { error } = await this.supabase
          .from('crm_contacts')
          .upsert(contactRows, { onConflict: 'nonprofit_id, email' });
        if (error) console.error('[KindfulAdapter] contact upsert error:', error.message);
      }
      if (giftRows.length > 0) {
        const { error } = await this.supabase
          .from('donations')
          .upsert(giftRows, { onConflict: 'nonprofit_id, connector_id, external_id' });
        if (error) console.error('[KindfulAdapter] transaction upsert error:', error.message);
      }

      // Truncation and retries travel with the counts, so an incomplete sync
      // can never read as a clean one.
      const warnings = [
        ...walkWarnings('contacts', contactWalk),
        ...walkWarnings('transactions', transactionWalk),
      ];

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { contacts: contactRows.length, donations: giftRows.length },
        ...(warnings.length > 0 ? { warnings } : {}),
      };
      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  // Non-OAuth Customer API application token uses Rails-style token auth
  // (Authorization: Token token="..."). The separate OAuth partner flow uses a
  // Bearer token; this adapter is the org's own application token.
  private authHeaders(apiKey: string): Record<string, string> {
    return { Authorization: `Token token="${apiKey}"`, Accept: 'application/json' };
  }

  /**
   * Walk one spec endpoint to the end, or to the runtime's page ceiling.
   *
   * The retired loop also tolerated a bare top-level array as the record list.
   * That branch was defensive rather than observed: both endpoints the adapter
   * calls answer with the resource-keyed envelope the spec declares, and a
   * spec carries one items path by design. Recorded here rather than dropped
   * in silence, because a vendor shape change would now end a walk at zero
   * records instead of reading the array.
   */
  private walk(
    endpoint: 'contacts' | 'transactions',
    headers: Record<string, string>,
  ): Promise<FetchAllResult> {
    return fetchAll({
      spec: kindfulSpec,
      endpoint,
      baseUrl: `${API_BASE}/`,
      headers,
      deps: runtimeDeps,
    });
  }
}
