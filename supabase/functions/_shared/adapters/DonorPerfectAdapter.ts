/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { mapDonorPerfectGift } from './mappers/crmMappers.ts';
import { giftRow } from './mappers/rows.ts';
import { fetchGuardedRedirects, fetchNoRedirect } from '../ssrfGuard.ts';
import { donorperfectSpec } from '../connectors/specs/donorperfect.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const DONORPERFECT_BASE_URL = 'https://api.donorperfect.net/v1/';

/**
 * Runtime deps that carry the API key as a query parameter.
 *
 * DonorPerfect authenticates with the key on the URL (its documented API takes
 * `apikey=` as a query parameter and offers no header auth), but the runtime
 * carries credentials via headers only, on purpose, so a spec can never leak
 * one. The adapter therefore appends the key here and DELEGATES to the same
 * guarded fetch the runtime defaults to: every redirect hop is still
 * re-validated (SEC-08), and the key appears in no spec and no path.
 */
function depsWithApiKey(apiKey: string): RuntimeDeps {
  return {
    request: (url, init) => {
      const withKey = new URL(url);
      withKey.searchParams.set('apiKey', apiKey);
      return fetchGuardedRedirects(withKey.toString(), init);
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
  };
}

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
 * DonorPerfectAdapter: Implementation of the DonorPerfect CRM connector.
 * Handles API Key authentication and donor/gift data extraction.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/donorperfect.ts`: a full offset walk over limit/offset windows until a
 * short page, honouring Retry-After on 429 and backing off on transient
 * failures. This replaced exactly one donor/search and one gift/search request
 * with no paging at all, which capped every sync at whatever the first response
 * carried and reported success.
 */
export class DonorPerfectAdapter extends BaseAdapter {
  protected override provider = 'donorperfect' as const;
  protected override category = 'crm' as const;

  /**
   * DonorPerfect uses an API key and a custom API base URL.
   */
  async connect(params: Record<string, any>): Promise<any> {
    const { apiKey } = params;
    if (!apiKey) throw new Error('DonorPerfect API Key is required');

    // Test connectivity
    const testResp = await fetchNoRedirect(
      `https://api.donorperfect.net/v1/donor/search?keyword=test&apiKey=${apiKey}`,
    );
    if (testResp.status === 401) throw new Error('Invalid DonorPerfect API Key');

    // Standard check for connector existence
    await this.ensureConnector({
      auth_type: 'apiKey',
      status: 'connected',
    });

    // Save and encrypt credentials
    const connector = await this.saveCredentials({ apiKey });

    return {
      connectorId: connector.id,
      status: 'connected',
    };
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

  async fullSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.ensureConnector();
    const credentials = await this.getCredentials();
    const apiKey = credentials.apiKey;
    const run = await this.startSyncRun('full');
    const runId = run.id;

    try {
      // Full offset walks over limit/offset windows until a short page, the
      // runtime honouring Retry-After on 429 and backing off on 5xx. This
      // replaced two bare single requests that could never see past the
      // vendor's 500-row retrieval ceiling.
      const deps = depsWithApiKey(apiKey);
      const [donorWalk, giftWalk] = await Promise.all([
        fetchAll({
          spec: donorperfectSpec,
          endpoint: 'donors',
          baseUrl: DONORPERFECT_BASE_URL,
          headers: {},
          deps,
        }),
        fetchAll({
          spec: donorperfectSpec,
          endpoint: 'gifts',
          baseUrl: DONORPERFECT_BASE_URL,
          headers: {},
          deps,
        }),
      ]);

      // PROCESS AND PERSIST DATA
      const stats = await this.processSyncData(
        runId,
        connector.id,
        donorWalk.records as Record<string, any>[],
        giftWalk.records as Record<string, any>[],
      );

      const warnings = [...walkWarnings('donors', donorWalk), ...walkWarnings('gifts', giftWalk)];

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId,
        synced: {
          contacts: stats.contactsSynced,
          donations: stats.donationsSynced,
        },
        ...(warnings.length > 0 ? { warnings } : {}),
      };

      await this.completeSyncRun(runId, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(runId, err.message);
      throw err;
    }
  }

  private async processSyncData(
    runId: string,
    connectorId: string,
    donors: any[],
    gifts: any[],
  ): Promise<any> {
    const { supabase, nonprofitId } = this;

    // Contact Upsert
    const contactRows = donors
      .map((d) => ({
        nonprofit_id: nonprofitId,
        connector_id: connectorId,
        entity_type: 'person',
        first_name: d.first_name,
        last_name: d.last_name,
        email: d.email,
        phone: d.phone,
        address_line1: d.address,
        address_city: d.city,
        address_state: d.state,
        address_zip: d.zip,
        source_updated_at: d.last_modified,
        last_sync_run_id: runId,
      }))
      .filter((c) => c.email);

    if (contactRows.length > 0) {
      await supabase
        .from('crm_contacts')
        .upsert(contactRows, { onConflict: 'nonprofit_id, email' });
    }

    // Donation Upsert, through the shared canonical projection. The hand-rolled
    // row this replaces dropped the fund dimension entirely.
    const ctx = { nonprofitId, connectorId, runId, now: this.now() };
    const donationRows = gifts.map((g) => ({
      ...giftRow(mapDonorPerfectGift(g), ctx, 'donorperfect', 'completed', {
        name: g.donor_name ?? null,
        email: null,
      }),
      // Preserved deliberately: see the note in LGLAdapter.
      created_at: g.date,
    }));

    if (donationRows.length > 0) {
      await supabase
        .from('donations')
        .upsert(donationRows, { onConflict: 'nonprofit_id, connector_id, external_id' });
    }

    return {
      contactsSynced: contactRows.length,
      donationsSynced: donationRows.length,
    };
  }
}
