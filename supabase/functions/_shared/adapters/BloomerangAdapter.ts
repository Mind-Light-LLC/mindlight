/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import type { ConnectorWriteExternalRef, ConnectorWritePlan } from '../connectorWriteContract.ts';
import { readExternalRef } from './mappers/writeMappers.ts';
import { mapBloomerangTransaction } from './mappers/crmMappers.ts';
import type { CanonicalConstituent } from './mappers/canonical.ts';
import { mapBloomerangPledge } from './mappers/pledges.ts';
import { syncPledges, type PledgeSyncResult } from '../finance/pledgeSync.ts';
import { bloomerangSpec } from '../connectors/specs/bloomerang.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import { realEmail } from '../importIdentity.ts';
import { asObj, buildVaultConnectMeta } from './specDrivenMapping.ts';
import { persistContactsAndDonations } from './specDrivenPersistence.ts';
import { markConnectorDisconnected, readConnectorSnapshot } from './specDrivenGrantPersistence.ts';
import { classifyConnectorSyncError } from './specDrivenFinance.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const BLOOMERANG_BASE_URL = 'https://api.bloomerang.co/v2/';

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

function toCanonicalConstituent(raw: Record<string, unknown>): CanonicalConstituent {
  const email = asObj(raw.PrimaryEmail);
  const phone = asObj(raw.PrimaryPhoneNumber);
  const addr = asObj(raw.PrimaryAddress);
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const first = str(raw.FirstName);
  const last = str(raw.LastName);
  const full = str(raw.FullName);
  const isOrg = str(raw.Type)?.toLowerCase() === 'organization';
  return {
    external_id: String(raw.Id ?? raw.id ?? ''),
    entity_type: isOrg || (!first && !last && Boolean(full)) ? 'organization' : 'person',
    first_name: first,
    last_name: last,
    name: full,
    org_name: isOrg ? full : undefined,
    email: realEmail(email.Value) ?? undefined,
    phone: str(phone.Value),
    address_line1: str(addr.Street),
    address_city: str(addr.City),
    address_state: str(addr.State),
    address_zip: str(addr.PostalCode),
    source_updated_at: str(raw.LastModifiedDate),
    source_record: raw,
  };
}

/**
 * BloomerangAdapter: Implementation of the Bloomerang CRM connector.
 * Handles API Key authentication and constituent/transaction data extraction.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/bloomerang.ts`: a full offset walk over skip/take pages until a short
 * page, honouring Retry-After on 429 and backing off on transient failures.
 * This replaced single take=100 (and take=200 pledge) requests that silently
 * truncated every org past the first page.
 */
export class BloomerangAdapter extends BaseAdapter {
  protected override provider = 'bloomerang' as const;
  protected override category = 'crm' as const;

  constructor(
    provider: string,
    nonprofitId: string,
    supabase: ConstructorParameters<typeof BaseAdapter>[2],
    private readonly deps: RuntimeDeps = runtimeDeps,
  ) {
    super(provider, nonprofitId, supabase);
  }

  /**
   * Bloomerang uses API keys for connection.
   */
  async connect(params: Record<string, unknown>): Promise<{ connectorId: string; status: string }> {
    const apiKey = typeof params?.apiKey === 'string' ? params.apiKey.trim() : '';
    if (!apiKey) throw new Error('Bloomerang API Key is required');

    const testResp = await fetchNoRedirect(`${BLOOMERANG_BASE_URL}constituents?skip=0&take=1`, {
      headers: { 'X-API-KEY': apiKey },
    });
    await testResp.body?.cancel().catch(() => {});
    if (!testResp.ok) {
      if (testResp.status === 401 || testResp.status === 403) {
        throw new Error('Invalid Bloomerang API Key');
      }
      throw new Error(`Bloomerang connection check failed with HTTP ${testResp.status}`);
    }

    const snap = await readConnectorSnapshot(this.supabase, this.nonprofitId, this.provider);
    const prevSettings = asObj(snap?.settings);
    const meta = buildVaultConnectMeta(
      snap?.account_metadata,
      apiKey,
      params.userId,
      this.now(),
      'HTTP 200 probe succeeded on /v2/constituents',
    );
    const connector = await this.saveCredentials(
      { apiKey },
      {
        auth_type: 'api_key',
        account_metadata: meta,
        ...(Object.keys(prevSettings).length ? { settings: prevSettings } : {}),
      },
    );
    return { connectorId: connector.id, status: 'connected' };
  }

  async disconnect(): Promise<void> {
    await markConnectorDisconnected(
      this.supabase,
      this.nonprofitId,
      this.provider,
      this.now(),
      () => this.clearCredentials(),
    );
  }

  async getStatus(): Promise<Record<string, unknown> | null> {
    const { data: conn } = await this.supabase
      .from('integration_connectors')
      .select('*')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .single();
    return (conn as Record<string, unknown> | null) ?? null;
  }

  async incrementalSync(params: Record<string, unknown> = {}): Promise<ConnectorSyncResult> {
    const since =
      typeof params?.since === 'string' && params.since.trim() ? params.since.trim() : undefined;
    return since ? await this.runSync('incremental', since) : await this.fullSync(params);
  }

  /**
   * Write-out: create the constituent or transaction described by an already
   * governed plan. Governance ran in `connectorWriteDispatch`; this is auth plus
   * HTTP and nothing else.
   */
  async writeRecord(
    plan: ConnectorWritePlan,
    _connector: Record<string, unknown>,
  ): Promise<ConnectorWriteExternalRef> {
    const envelope = plan.envelope;
    if (!envelope) throw new Error('Bloomerang write plan carried no request envelope');

    const { apiKey } = await this.getCredentials();
    const resp = await fetchNoRedirect(`https://api.bloomerang.co${envelope.path}`, {
      method: envelope.method,
      headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(envelope.body),
    });

    const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resp.ok) {
      const msg = data?.Message ?? data?.message;
      const detail =
        typeof msg === 'string' && msg ? msg : `HTTP ${resp.status} ${resp.statusText}`;
      throw new Error(`Bloomerang rejected the write: ${detail}`);
    }

    return readExternalRef('bloomerang', data ?? {});
  }

  private async runPledgeBatch(connectorId: string, runId: string, apiKey: string, since?: string) {
    let pledgeWalk: FetchAllResult | null = null;
    const result = await syncPledges({
      supabase: this.supabase,
      nonprofitId: this.nonprofitId,
      connectorId,
      runId,
      source: 'bloomerang',
      now: () => this.now(),
      asOf: this.now().slice(0, 10),
      fetchPledges: async () => {
        pledgeWalk = await fetchAll({
          spec: bloomerangSpec,
          endpoint: 'pledges',
          baseUrl: BLOOMERANG_BASE_URL,
          headers: { 'X-API-KEY': apiKey },
          since,
          deps: this.deps,
        });
        return pledgeWalk.records;
      },
      mapPledge: mapBloomerangPledge,
    });
    return {
      result,
      warnings: [...result.gaps, ...(pledgeWalk ? walkWarnings('pledges', pledgeWalk) : [])],
    };
  }

  /**
   * Pull pledges: contributions receivable. Separate from fullSync() because a
   * pledge is an accrual concern on a close cadence, not part of the gift feed.
   */
  async syncPledgeSchedule(params?: { since?: string }): Promise<PledgeSyncResult> {
    const connector = await this.requireSyncableConnector();
    const { apiKey } = await this.getCredentials();
    const since =
      typeof params?.since === 'string' && params.since.trim() ? params.since.trim() : undefined;
    const run = await this.startSyncRun(since ? 'incremental' : 'full', {
      mapping_version: 'pledges-v1',
    });
    try {
      const { result, warnings } = await this.runPledgeBatch(connector.id, run.id, apiKey, since);
      await this.completeSyncRun(run.id, {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: {
          pledges: result.pledgesUpserted,
          pledge_installments: result.installmentsUpserted,
        },
        warnings,
      });
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      await this.failSyncRun(run.id, message);
      throw err;
    }
  }

  async fullSync(_params: Record<string, unknown> = {}): Promise<ConnectorSyncResult> {
    return await this.runSync('full', undefined);
  }

  private async runSync(
    mode: 'full' | 'incremental',
    since: string | undefined,
  ): Promise<ConnectorSyncResult> {
    const connector = await this.requireSyncableConnector();
    const priorLastSyncedAt = connector.last_synced_at ?? null;
    const { apiKey } = await this.getCredentials();
    const run = await this.startSyncRun(mode, { mapping_version: 'canonical-v1' });

    try {
      const headers = { 'X-API-KEY': apiKey };
      const [constituents, transactions] = await Promise.all([
        fetchAll({
          spec: bloomerangSpec,
          endpoint: 'constituents',
          baseUrl: BLOOMERANG_BASE_URL,
          headers,
          since,
          deps: this.deps,
        }),
        fetchAll({
          spec: bloomerangSpec,
          endpoint: 'transactions',
          baseUrl: BLOOMERANG_BASE_URL,
          headers,
          since,
          deps: this.deps,
        }),
      ]);
      const counts = await this.processSyncData(
        run.id,
        connector.id,
        constituents.records,
        transactions.records,
      );
      const warnings = [
        ...walkWarnings('constituents', constituents),
        ...walkWarnings('transactions', transactions),
      ];
      let pledgesCount = 0;
      if (mode === 'incremental' && since) {
        const p = await this.runPledgeBatch(connector.id, run.id, apiKey, since);
        pledgesCount = p.result.pledgesUpserted;
        warnings.push(...p.warnings);
      }
      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: {
          contacts: counts.contactsSynced,
          donations: counts.donationsSynced,
          ...(pledgesCount > 0 ? { pledges: pledgesCount } : {}),
        },
        ...(warnings.length > 0 ? { warnings } : {}),
      };
      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status = classifyConnectorSyncError(err) === 'transient' ? 'degraded' : 'error';
      await this.failSyncRun(run.id, message);
      await this.supabase
        .from('integration_connectors')
        .update({
          status,
          is_enabled: true,
          last_synced_at: priorLastSyncedAt,
          error_message: message,
          updated_at: this.now(),
        })
        .eq('id', connector.id)
        .eq('nonprofit_id', this.nonprofitId);
      throw err;
    }
  }

  private async processSyncData(
    runId: string,
    connectorId: string,
    constituents: unknown[],
    transactions: unknown[],
  ): Promise<{ contactsSynced: number; donationsSynced: number }> {
    const ctx = { nonprofitId: this.nonprofitId, connectorId, runId, now: this.now() };
    const canonicalConstituents = constituents
      .map((c) => toCanonicalConstituent(asObj(c)))
      .filter((c) => Boolean(c.external_id && (c.email || c.last_name || c.name || c.org_name)));
    const rawById = new Map<string, Record<string, unknown>>();
    const canonicalGifts = transactions.map((t) => {
      const obj = asObj(t);
      const m = mapBloomerangTransaction(obj);
      if (m.external_id) rawById.set(m.external_id, obj);
      return m;
    });
    const { contacts, donations } = await persistContactsAndDonations({
      supabase: this.supabase,
      ctx,
      source: 'bloomerang',
      constituents: canonicalConstituents,
      gifts: canonicalGifts,
      extraDonationFields: (g) => {
        const raw = rawById.get(g.external_id),
          rawName = typeof raw?.ConstituentName === 'string' ? raw.ConstituentName : null;
        return {
          ...(rawName ? { donor_name: rawName } : {}),
          created_at: (typeof raw?.Date === 'string' && raw.Date) || g.received_date || ctx.now,
        };
      },
    });
    return { contactsSynced: contacts, donationsSynced: donations };
  }
}
