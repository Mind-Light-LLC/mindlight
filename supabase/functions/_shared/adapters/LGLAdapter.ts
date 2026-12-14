/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { mapLglGift } from './mappers/crmMappers.ts';
import { giftRow } from './mappers/rows.ts';
import { mapLglPledge } from './mappers/pledges.ts';
import { syncPledges, type PledgeSyncResult } from '../finance/pledgeSync.ts';
import { littlegreenlightSpec } from '../connectors/specs/littlegreenlight.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  loadContactIdsBySourceId,
  planContactRowWrites,
  realEmail,
  writeContactRows,
} from '../importIdentity.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const LGL_BASE_URL = 'https://api.littlegreenlight.com/api/v1/';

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
 * LGLAdapter: Implementation of the Little Green Light connector using the modular adapter pattern.
 * This class encapsulates all logic for connecting to, syncing from, and enriching data from LGL.
 *
 * Ported from the monolithic integration-api on March 31, 2026.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/littlegreenlight.ts`: a full offset walk over limit/offset pages until
 * a short page, honouring Retry-After on 429 and backing off on transient 5xx.
 * This replaced a private loop that already paged but treated ANY non-2xx after
 * the first page as the end of the list, so a rate limit on page three returned
 * two pages and reported success, and a 429 on page one failed the whole sync.
 */
export class LGLAdapter extends BaseAdapter {
  protected override provider = 'littlegreenlight' as const;
  protected override category = 'crm' as const;

  /**
   * The org's stored token as a request header. LGL authenticates with a bearer
   * token, so the credential never rides in a path or a query parameter where it
   * would reach a log or a redirect target.
   */
  private authHeaders(apiKey: string): Record<string, string> {
    return { Authorization: `Bearer ${apiKey}` };
  }

  /**
   * Connects to LGL using an API Key.
   */
  async connect(params: Record<string, any>): Promise<any> {
    const { apiKey } = params;
    if (!apiKey) throw new Error('apiKey is required');

    // 1. Verify API key
    const testResp = await fetchNoRedirect(
      'https://api.littlegreenlight.com/api/v1/constituents?limit=1',
      {
        headers: this.authHeaders(apiKey),
      },
    );

    if (!testResp.ok) {
      throw new Error(`LGL API key validation failed: ${testResp.status}`);
    }

    // 2. Register the connector and store the key in connector_credentials.
    //    No account name is written: LGL's v1 API exposes none on the probe,
    //    and the label this used to hard-code named our own foundation on
    //    every customer's row.
    const connector = await this.saveCredentials({ apiKey }, { authType: 'api_key' });

    return {
      connectorId: connector.id,
      status: 'connected',
    };
  }

  /**
   * Disconnects the LGL account.
   */
  async disconnect(): Promise<any> {
    await this.supabase
      .from('integration_connectors')
      .update({
        status: 'disconnected',
        is_enabled: false,
        updated_at: this.now(),
      })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider);
  }

  /**
   * Returns current sync status.
   */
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

  /**
   * Pull pledges: the promises this org is owed, which is contributions
   * receivable. Deliberately separate from fullSync() because a pledge is an
   * accrual concern on a close cadence, not part of the gift feed.
   */
  async syncPledgeSchedule(): Promise<PledgeSyncResult> {
    const connector = await this.requireSyncableConnector();
    const { apiKey } = await this.getCredentials();
    const run = await this.startSyncRun('full', { mapping_version: 'pledges-v1' });

    try {
      let pledgeWalk: FetchAllResult | null = null;
      const result = await syncPledges({
        supabase: this.supabase,
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        source: 'little_green_light',
        now: () => this.now(),
        asOf: this.now().slice(0, 10),
        fetchPledges: async () => {
          // Full offset walk over limit/offset pages (429/Retry-After handled
          // by the runtime).
          pledgeWalk = await fetchAll({
            spec: littlegreenlightSpec,
            endpoint: 'pledges',
            baseUrl: LGL_BASE_URL,
            headers: this.authHeaders(apiKey),
            deps: runtimeDeps,
          });
          return pledgeWalk.records;
        },
        mapPledge: mapLglPledge,
      });

      await this.completeSyncRun(run.id, {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: {
          pledges: result.pledgesUpserted,
          pledge_installments: result.installmentsUpserted,
        },
        // The gaps are the point: a receivable withheld for unknown
        // conditionality has to travel with the number, not behind it. A
        // truncated walk rides alongside them for the same reason.
        warnings: [...result.gaps, ...(pledgeWalk ? walkWarnings('pledges', pledgeWalk) : [])],
      });

      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  /**
   * Performs a comprehensive sync fetching constituents and gifts.
   */
  async fullSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const { supabase, nonprofitId } = this;

    // 1. Load the connector (any state a sync can repair) and decrypt the key
    const connector = await this.requireSyncableConnector();
    const { apiKey } = await this.getCredentials();

    // 2. Start sync run
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      // 3. Extraction. Full offset walks over limit/offset pages until a short
      //    page, with the runtime honouring Retry-After on 429 and backing off
      //    on 5xx. The endpoint paths, paging and items path are declared in
      //    the spec rather than built here.
      const headers = this.authHeaders(apiKey);
      const [constituentWalk, giftWalk] = await Promise.all([
        fetchAll({
          spec: littlegreenlightSpec,
          endpoint: 'constituents',
          baseUrl: LGL_BASE_URL,
          headers,
          deps: runtimeDeps,
        }),
        fetchAll({
          spec: littlegreenlightSpec,
          endpoint: 'gifts',
          baseUrl: LGL_BASE_URL,
          headers,
          deps: runtimeDeps,
        }),
      ]);

      const constituents = constituentWalk.records as Record<string, any>[];
      const gifts = giftWalk.records as Record<string, any>[];

      // 4. Processing & Upserting
      const stats = await this.processSyncData(run.id, connector.id, constituents, gifts);

      // 5. Finalize run. Truncation and retries travel with the counts, so an
      //    incomplete sync can never read as a clean one.
      const warnings = [
        ...walkWarnings('constituents', constituentWalk),
        ...walkWarnings('gifts', giftWalk),
      ];

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: {
          contacts: constituents.length,
          donations: gifts.length,
        },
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
   * Core processing logic: identity reconciliation, donor aggregation, and canonical upsents.
   */
  private async processSyncData(
    runId: string,
    connectorId: string,
    constituents: any[],
    gifts: any[],
  ): Promise<any> {
    const { supabase, nonprofitId } = this;

    // 1. Build constituent map for fast lookup
    const constituentMap: Record<string, any> = {};
    for (const c of constituents) {
      const cid = String(c.id || c.constituent_id);
      constituentMap[cid] = c;
    }

    // 2. Aggregate gift data per donor
    const aggregates: Record<string, any> = {};
    for (const g of gifts) {
      const cid = String(g.constituent_id);
      const amount = parseFloat(g.received_amount || g.amount || 0);
      if (!aggregates[cid]) {
        aggregates[cid] = { total: 0, count: 0 };
      }
      aggregates[cid].total += amount;
      aggregates[cid].count++;
    }

    // 3. Upsert into crm_contacts (simplified for robustness)
    const contacts = constituents.map((c) => {
      const cid = String(c.id);
      const agg = aggregates[cid] || { total: 0, count: 0 };
      return {
        nonprofit_id: nonprofitId,
        connector_id: connectorId,
        entity_type: c.org_name && !c.first_name ? 'organization' : 'person',
        first_name: c.first_name || c.org_name || 'Unknown',
        last_name: c.last_name || (c.org_name ? '' : 'Donor'),
        email: realEmail(c.email_address || c.email),
        lgl_constituent_id: cid,
        total_given: agg.total,
        gift_count: agg.count,
        last_sync_run_id: runId,
        updated_at: this.now(),
      };
    });

    // Keyed on the constituent id, never the email (T262): a constituent with
    // no email is stored with none, and a null never matches an email-keyed
    // upsert. An email upsert also cannot target the per-org unique index on
    // lgl_constituent_id, which is partial, so the known ids are read first and
    // updated by primary key. A write error is thrown, not logged: a logged
    // error let the run finish as a success with zero contacts written.
    const sourceIdOf = (row: Record<string, unknown>) =>
      row.lgl_constituent_id ? String(row.lgl_constituent_id) : null;
    const known = await loadContactIdsBySourceId(supabase, nonprofitId, 'lgl_constituent_id');
    await writeContactRows(supabase, planContactRowWrites(contacts, sourceIdOf, known), 'LGL');

    const contactIdByConstituent = await loadContactIdsBySourceId(
      supabase,
      nonprofitId,
      'lgl_constituent_id',
    ).catch((err: Error) => {
      throw new Error(`LGL contact lookup failed: ${err.message}`);
    });

    // 4. Upsert into donations, through the shared canonical projection so this
    //    adapter writes the same columns as every other one. It used to build
    //    the row by hand and dropped fund, campaign, and appeal entirely.
    const ctx = { nonprofitId, connectorId, runId, now: this.now() };
    const donations = gifts.map((g) => {
      const canonical = mapLglGift(g);
      const donor = {
        name: `${g.first_name || ''} ${g.last_name || ''}`.trim() || g.org_name || null,
        email: g.email_addresses?.[0]?.address || null,
      };
      return {
        ...giftRow(
          canonical,
          ctx,
          'little_green_light',
          'completed',
          donor,
          contactIdByConstituent.get(String(g.constituent_id)) ?? null,
        ),
        lgl_gift_id: String(g.id),
        lgl_constituent_id: String(g.constituent_id),
        // Preserved deliberately. received_date is now populated as the business
        // date, but 47 call sites still read created_at as the gift date, so
        // clearing it here would move every revenue chart. Those call sites
        // migrate to received_date separately.
        created_at: canonical.received_date || this.now(),
      };
    });

    const { error: donErr } = await supabase
      .from('donations')
      .upsert(donations, { onConflict: 'nonprofit_id, connector_id, external_id' });

    if (donErr) throw new Error(`LGL donation upsert failed: ${donErr.message}`);

    return {
      contactsSynced: contacts.length,
      donationsSynced: donations.length,
    };
  }
}
