/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { mapNeonAccount, mapNeonDonation, reshapeNeonListAccount } from './mappers/crmMappers.ts';
import {
  aggregateGifts,
  constituentRow,
  donorLookup,
  donorRefForGift,
  giftRow,
  normalizeDonationStatus,
  type RowContext,
} from './mappers/rows.ts';
import { neoncrmSpec, neonPageStart } from '../connectors/specs/neoncrm.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const API_BASE = 'https://api.neoncrm.com/v2';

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
 * NeonAdapter: Neon CRM connector using the org's own API key (HTTP Basic:
 * username = Neon org id, password = API key). No platform secret. Accounts +
 * donations are normalized by the unit-tested mapNeonAccount / mapNeonDonation.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/neoncrm.ts`: a full walk of Neon's zero-based currentPage/pageSize
 * pagination until a short page, honouring Retry-After on 429 and backing off
 * on transient 5xx. This replaced a private loop that already paged but treated
 * ANY non-2xx after the first page as the end of the list, so a rate limit on
 * page three returned two pages and reported success, and a 429 on page one
 * failed the whole sync. It also stopped at its own 500-page cap with no way to
 * say that it had.
 */
export class NeonAdapter extends BaseAdapter {
  protected override provider = 'neoncrm' as const;
  protected override category = 'crm' as const;

  async connect(params: Record<string, any>): Promise<any> {
    const orgId = params?.orgId;
    const apiKey = params?.apiKey;
    if (!orgId || !apiKey) throw new Error('Neon org id and API key are required');

    const test = await fetchNoRedirect(`${API_BASE}/accounts?currentPage=0&pageSize=1`, {
      headers: this.authHeaders(orgId, apiKey),
    });
    if (!test.ok) throw new Error(`Neon credential validation failed: ${test.status}`);

    const connector = await this.saveCredentials({ orgId, apiKey }, { auth_type: 'api_key' });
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
      throw new Error('Active Neon connector not found');
    }
    const { orgId, apiKey } = await this.getCredentials();
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      // Extraction. Full walks over Neon's zero-based currentPage/pageSize
      // pagination until a short page, with the runtime honouring Retry-After
      // on 429 and backing off on 5xx. The endpoint paths, paging and items
      // path are declared in the spec rather than built here.
      const headers = this.authHeaders(orgId, apiKey);
      const [accountWalk, donationWalk] = await Promise.all([
        this.walk('accounts', headers),
        this.walk('donations', headers),
      ]);

      const rawAccounts = accountWalk.records as Record<string, any>[];
      const rawDonations = donationWalk.records as Record<string, any>[];

      const ctx: RowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        now: this.now(),
      };

      const accounts = rawAccounts.map((a) => mapNeonAccount(reshapeNeonListAccount(a)));
      const gifts = rawDonations.map(mapNeonDonation);
      const donors = donorLookup(accounts);
      const byDonor = aggregateGifts(gifts);

      const contactRows = accounts.map((c) =>
        constituentRow(c, ctx, 'neoncrm', byDonor.get(c.external_id)),
      );
      const giftRows = gifts.map((g) =>
        giftRow(g, ctx, 'neoncrm', normalizeDonationStatus(g.status), donorRefForGift(g, donors)),
      );

      if (contactRows.length > 0) {
        const { error } = await this.supabase
          .from('crm_contacts')
          .upsert(contactRows, { onConflict: 'nonprofit_id, email' });
        if (error) console.error('[NeonAdapter] account upsert error:', error.message);
      }
      if (giftRows.length > 0) {
        const { error } = await this.supabase
          .from('donations')
          .upsert(giftRows, { onConflict: 'nonprofit_id, connector_id, external_id' });
        if (error) console.error('[NeonAdapter] donation upsert error:', error.message);
      }

      // Truncation and retries travel with the counts, so an incomplete sync
      // can never read as a clean one.
      const warnings = [
        ...walkWarnings('accounts', accountWalk),
        ...walkWarnings('donations', donationWalk),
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

  /**
   * The org's Basic credential as a request header. The org id and key are
   * joined and encoded here so the pair never rides in a path or a query
   * parameter, where it would reach a log or a redirect target.
   */
  private authHeaders(orgId: string, apiKey: string): Record<string, string> {
    return { Authorization: `Basic ${btoa(`${orgId}:${apiKey}`)}`, Accept: 'application/json' };
  }

  /**
   * Walk one spec endpoint to the end, or to the runtime's page ceiling.
   *
   * Seeded with `neonPageStart()` because Neon numbers pages from zero while
   * the runtime's `page` style numbers from one; without it the first
   * `pageSize` records of every walk would be skipped silently. The reasoning,
   * and the runtime change that would retire the seed, are on the function.
   */
  private walk(
    endpoint: 'accounts' | 'donations',
    headers: Record<string, string>,
  ): Promise<FetchAllResult> {
    return fetchAll({
      spec: neoncrmSpec,
      endpoint,
      baseUrl: `${API_BASE}/`,
      headers,
      checkpoint: neonPageStart(),
      deps: runtimeDeps,
    });
  }
}
