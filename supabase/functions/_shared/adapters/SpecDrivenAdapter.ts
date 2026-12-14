/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * One adapter that executes ANY `rest_api_key` connector spec.
 *
 * ── What it ends ─────────────────────────────────────────────────────────────
 *
 * Thirteen provider adapters, 4,496 lines across 15 files, and every one of them
 * re-solves the same four things: build the request, walk the pages, survive a
 * hiccup, upsert the rows. Connector 14 cost what connector 13 did, so the
 * 2026-08-20 target (one spec, one fixture directory, zero lines elsewhere) was
 * a target on paper. This is the file that makes it real: a spec describes the
 * endpoints, `fetchAll` executes them, `mappers/rows.ts` projects the rows, and
 * a new connector contributes DATA rather than code.
 *
 * ── What it deliberately does not do ─────────────────────────────────────────
 *
 * No OAuth (C0.2 puts a re-authorize seam in the runtime; until then a spec
 * whose transport is `rest_oauth` is refused in the constructor rather than
 * half-executed). No write-out. No provider quirks: a vendor needing one is a
 * vendor whose spec is wrong, or a runtime cell, and both are visible.
 */
import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { normalizeProviderKey } from '../connectorGovernance.ts';
import type { CanonicalConstituent, CanonicalGift } from './mappers/canonical.ts';
import type { CanonicalGrantApplication } from './mappers/canonicalGrants.ts';
import {
  classifyConnectorSyncError,
  toFinancialAccount,
  toFinancialTransaction,
  type CanonicalFinancialAccount,
  type CanonicalFinancialTransaction,
} from './specDrivenFinance.ts';
import type { RowContext } from './mappers/rows.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';
import type { PageState } from '../connectors/runtime/paging.ts';
import type { ConnectorSpec } from '../connectors/types.ts';
import {
  asObj,
  authFields,
  buildAuthHeaders,
  buildVaultConnectMeta,
  mapRecord,
  probeEndpoint,
  toConstituent,
  toGift,
  toGrantApplication,
  walkWarnings,
} from './specDrivenMapping.ts';
import { writeSpecDrivenRows } from './specDrivenPersistence.ts';
import {
  markConnectorDisconnected,
  readConnectorSnapshot,
  stampAccountMetadata,
} from './specDrivenGrantPersistence.ts';

const RECONCILE_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Real clock and timer. Tests inject stubs through the constructor; production never should. */
const PRODUCTION_DEPS: RuntimeDeps = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/** Canonical entities this adapter can project and persist/report. */
const WRITABLE_ENTITIES = new Set([
  'constituent',
  'gift',
  'grant_application',
  'account',
  'financial_account',
  'ledger_entry',
  'financial_transaction',
]);
const FINANCE_ENTITIES = new Set([
  'account',
  'financial_account',
  'ledger_entry',
  'financial_transaction',
]);

export class SpecDrivenAdapter extends BaseAdapter {
  private readonly spec: Readonly<ConnectorSpec>;
  private readonly deps: RuntimeDeps;
  private cachedCredentials: Record<string, any> | null = null;
  private lastGiftTotalAmount = 0;
  private lastSyncedGrants: CanonicalGrantApplication[] = [];

  constructor(
    spec: Readonly<ConnectorSpec>,
    provider: string,
    nonprofitId: string,
    supabase: any,
    deps: RuntimeDeps = PRODUCTION_DEPS,
  ) {
    super(normalizeProviderKey(provider) || provider, nonprofitId, supabase);
    // Refused rather than defaulted. A spec missing either of these describes a
    // connector this adapter cannot reach, and an adapter that constructs and
    // then fails on first use moves the error away from the cause.
    if (spec.transport !== 'rest_api_key' && spec.transport !== 'rest_oauth') {
      throw new Error(
        `SpecDrivenAdapter executes rest_api_key and rest_oauth specs; '${spec.slug}' declares ${spec.transport}`,
      );
    }
    if (!spec.baseUrl || (spec.transport === 'rest_api_key' && !spec.auth)) {
      throw new Error(`spec '${spec.slug}' declares no ${spec.baseUrl ? 'auth' : 'baseUrl'}`);
    }
    // A spec that declares `noCanonicalEntities` has said its records belong to
    // no canonical object. This adapter's entire job is projecting entities and
    // upserting them, so it would walk every endpoint and write nothing while
    // reporting a successful sync. Refused here, loudly, rather than becoming
    // the quietest possible version of the truncation bug this program exists
    // to end.
    if (Object.keys(spec.entities ?? {}).length === 0) {
      throw new Error(
        `spec '${spec.slug}' declares no canonical entities, so SpecDrivenAdapter has nothing ` +
          'to project; a connector like that needs an executor that knows where its records go',
      );
    }
    this.spec = spec;
    this.category = Object.keys(spec.entities ?? {}).some((k) => FINANCE_ENTITIES.has(k))
      ? 'accounting'
      : 'crm';
    this.deps = deps;
  }

  /**
   * The org's stored credentials. A seam, so a test can drive the whole sync
   * path without an encryption key or a credential row; production uses the
   * inherited `getCredentials`, which decrypts.
   */
  protected async resolveCredentials(): Promise<Record<string, any>> {
    if (this.cachedCredentials) return this.cachedCredentials;
    return await this.getCredentials();
  }

  /**
   * Exchange a stored OAuth refresh token for a fresh access token. Subclasses
   * or tests for `rest_oauth` connectors override this seam; `authorizeOAuth`
   * runs it through `BaseAdapter.withFreshAccessToken` so rotated refresh
   * tokens are persisted in one place.
   */
  protected refreshOAuthToken(_refreshToken: string): Promise<{
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  }> {
    return Promise.reject(
      new Error(`OAuth token refresh callback is not configured for '${this.spec.slug}'`),
    );
  }

  /**
   * Resolve fresh OAuth bearer headers on demand (before a sync walk and once
   * per page if the vendor answers 401 mid-walk).
   */
  protected async authorizeOAuth(): Promise<Record<string, string>> {
    const accessToken = await this.withFreshAccessToken((refreshToken) =>
      this.refreshOAuthToken(refreshToken),
    );
    return { Authorization: `Bearer ${accessToken}` };
  }

  /**
   * Validate the pasted credentials against the FIRST endpoint, then store them.
   *
   * One record, not one page: proving a key works should not cost the vendor a
   * full page on every Connect click. A 401 or 403 arrives here as the runtime's
   * thrown error, which is what the Connect UI needs, because a Connect button
   * that saves an unusable key is the 2026-08-20 Salesforce defect wearing a
   * different provider's name.
   */
  async connect(params: Record<string, any>): Promise<any> {
    const auth = this.spec.auth!;
    const headers = buildAuthHeaders(auth, params);
    const [key, endpoint] = Object.entries(this.spec.endpoints)[0];

    await fetchAll({
      spec: { ...this.spec, endpoints: { [key]: probeEndpoint(endpoint) } },
      endpoint: key,
      baseUrl: this.spec.baseUrl!,
      headers,
      deps: this.deps,
    });

    // Only the fields the spec's auth names. Storing whatever else the caller
    // sent would encrypt and keep values nobody declared and nothing reads.
    const credentials: Record<string, any> = {};
    for (const field of authFields(auth)) {
      const raw = params[field];
      credentials[field] = typeof raw === 'string' ? raw.trim() : (raw ?? '');
    }
    this.cachedCredentials = credentials;

    const primarySecret = auth.style === 'basic' ? credentials[auth.pass] : credentials[auth.from];
    const snap = await readConnectorSnapshot(this.supabase, this.nonprofitId, this.provider);
    const prevSettings = asObj(snap?.settings);
    const nextMeta = buildVaultConnectMeta(
      snap?.account_metadata,
      primarySecret,
      params.userId,
      this.now(),
      `HTTP 200 probe succeeded on ${key}`,
    );

    const connector = await this.saveCredentials(credentials, {
      auth_type: 'api_key',
      account_metadata: nextMeta,
      ...(Object.keys(prevSettings).length > 0 ? { settings: prevSettings } : {}),
    });
    return { connectorId: connector.id, status: 'connected' };
  }

  async disconnect(): Promise<any> {
    await markConnectorDisconnected(
      this.supabase,
      this.nonprofitId,
      this.provider,
      this.now(),
      () => this.clearCredentials(),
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

  async fullSync(params?: Record<string, unknown>): Promise<ConnectorSyncResult> {
    return await this.runSync('full', undefined, params);
  }

  /**
   * Persist pre-mapped canonical constituents and gifts (for example from an
   * iMessage or workspace CSV export) through the same connector sync-run ledger,
   * donor gift rollup, and upsert path used by live API walks.
   */
  async syncCanonicalBatch(
    constituents: CanonicalConstituent[],
    gifts: CanonicalGift[],
    warnings: string[] = [],
  ): Promise<ConnectorSyncResult> {
    const connector = await this.ensureConnector({
      status: 'connected',
      isEnabled: true,
      auth_type: this.spec.transport === 'rest_oauth' ? 'oauth' : 'api_key',
    });
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });
    try {
      const { result, giftTotalAmount } = await writeSpecDrivenRows({
        supabase: this.supabase,
        provider: this.provider,
        source: this.spec.slug,
        ctx: {
          nonprofitId: this.nonprofitId,
          connectorId: connector.id,
          runId: run.id,
          now: this.now(),
        },
        constituents,
        gifts,
        grants: [],
        accounts: [],
        transactions: [],
        warnings,
      });
      this.lastGiftTotalAmount = giftTotalAmount;
      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  /**
   * Incremental where the spec earns it, a full sync otherwise.
   *
   * `since` is only sent to an endpoint that declares which vendor field carries
   * a last-modified stamp. Guessing one would filter on a parameter the vendor
   * ignores, which returns everything while the run reports itself incremental.
   */
  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const since =
      typeof params?.since === 'string' && params.since.trim() ? params.since : undefined;
    const endpoints = Object.values(this.spec.endpoints);
    const filterable = endpoints.some((e) => Boolean(e.since));
    if (!since || !filterable) return await this.fullSync(params);

    const createdAfterOnly = endpoints.some((e) => e.since === 'created_after');
    if (createdAfterOnly) {
      const snap = await readConnectorSnapshot(this.supabase, this.nonprofitId, this.provider);
      const meta = asObj(snap?.account_metadata);
      const lastReconcileMs = Date.parse(String(meta.last_full_reconcile_at ?? ''));
      const nowMs = this.deps.now ? this.deps.now() : Date.now();
      if (!Number.isFinite(lastReconcileMs) || nowMs - lastReconcileMs > RECONCILE_INTERVAL_MS) {
        const result = await this.fullSync(params);
        await stampAccountMetadata(
          this.supabase,
          this.nonprofitId,
          this.provider,
          { ...meta, last_full_reconcile_at: new Date(nowMs).toISOString() },
          this.now(),
        );
        return result;
      }
    }
    return await this.runSync('incremental', since, params);
  }

  /** Walk every declared endpoint once, project the entities, upsert, report. */
  private async runSync(
    mode: 'full' | 'incremental',
    since: string | undefined,
    params?: Record<string, unknown>,
  ): Promise<ConnectorSyncResult> {
    const connector = await this.requireSyncableConnector();
    const priorLastSyncedAt = connector.last_synced_at ?? null;
    const isOAuth = this.spec.transport === 'rest_oauth';
    const headers = isOAuth
      ? {}
      : buildAuthHeaders(this.spec.auth!, await this.resolveCredentials());
    const authorize = isOAuth ? () => this.authorizeOAuth() : undefined;
    const run = await this.startSyncRun(mode, { mapping_version: 'canonical-v1' });

    try {
      const warnings: string[] = [];
      const cursor: Record<string, PageState> = {};
      const walks = new Map<string, FetchAllResult>();

      // Once per ENDPOINT, not once per entity: two entities may read the same
      // list, and paying the vendor twice for one response is a cost the spec
      // never asked for.
      for (const key of new Set(Object.values(this.spec.entities).map((e) => e.from))) {
        const endpoint = this.spec.endpoints[key];
        const walk = await fetchAll({
          spec: this.spec,
          endpoint: key,
          baseUrl: this.spec.baseUrl!,
          headers,
          authorize,
          since: endpoint?.since ? since : undefined,
          deps: this.deps,
        });
        walks.set(key, walk);
        warnings.push(...walkWarnings(key, walk));
        if (walk.checkpoint) cursor[key] = walk.checkpoint;
      }

      const constituents: CanonicalConstituent[] = [];
      const gifts: CanonicalGift[] = [];
      const grantApplications: CanonicalGrantApplication[] = [];
      const accounts: CanonicalFinancialAccount[] = [];
      const transactions: CanonicalFinancialTransaction[] = [];
      for (const [name, entity] of Object.entries(this.spec.entities)) {
        const records = walks.get(entity.from)?.records ?? [];
        if (name === 'constituent') {
          for (const r of records) constituents.push(toConstituent(mapRecord(entity, r), r));
        } else if (name === 'gift') {
          for (const r of records) gifts.push(toGift(mapRecord(entity, r), r));
        } else if (name === 'grant_application') {
          for (const r of records)
            grantApplications.push(toGrantApplication(mapRecord(entity, r), r));
        } else if (name === 'account' || name === 'financial_account') {
          for (const r of records) accounts.push(toFinancialAccount(mapRecord(entity, r), r));
        } else if (name === 'ledger_entry' || name === 'financial_transaction') {
          for (const r of records)
            transactions.push(toFinancialTransaction(mapRecord(entity, r), r));
        } else if (!WRITABLE_ENTITIES.has(name)) {
          warnings.push(
            `${name}: ${records.length} record(s) fetched and NOT written, because no row ` +
              'builder exists for this canonical entity yet',
          );
        }
      }
      this.lastSyncedGrants = grantApplications;

      const isTruncated = [...walks.values()].some((w) => w.truncated === true);
      const walkedEntities = new Set<string>();
      for (const name of Object.keys(this.spec.entities)) {
        if (name === 'account' || name === 'financial_account') walkedEntities.add('account');
        if (name === 'ledger_entry' || name === 'financial_transaction') {
          walkedEntities.add('transaction');
        }
      }
      const ctx: RowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        now: this.now(),
      };
      const { result, giftTotalAmount } = await writeSpecDrivenRows({
        supabase: this.supabase,
        provider: this.provider,
        source: this.spec.slug,
        ctx,
        constituents,
        gifts,
        grants: grantApplications,
        accounts,
        transactions,
        warnings,
        isScheduledSweep: params?.isScheduledSweep === true,
        forceOverwrite: params?.forceOverwrite === true,
        syncMode: mode,
        isTruncated,
        walkedEntities,
      });
      this.lastGiftTotalAmount = giftTotalAmount;
      const complete: ConnectorSyncResult = {
        ...result,
        ...(grantApplications.length > 0 ? { sampleRecords: grantApplications.slice(0, 3) } : {}),
        ...(Object.keys(cursor).length > 0 ? { cursor } : {}),
      };
      await this.completeSyncRun(run.id, complete);
      if (
        mode === 'full' &&
        Object.values(this.spec.endpoints).some((e) => e.since === 'created_after')
      ) {
        const snap = await readConnectorSnapshot(this.supabase, this.nonprofitId, this.provider);
        const nowMs = this.deps.now ? this.deps.now() : Date.now();
        await stampAccountMetadata(
          this.supabase,
          this.nonprofitId,
          this.provider,
          {
            ...asObj(snap?.account_metadata),
            last_full_reconcile_at: new Date(nowMs).toISOString(),
          },
          this.now(),
        );
      }
      return complete;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const nextStatus = classifyConnectorSyncError(err) === 'transient' ? 'degraded' : 'error';
      await this.failSyncRun(run.id, message);
      await this.supabase
        .from('integration_connectors')
        .update({
          status: nextStatus,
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

  getLastGiftTotalAmount(): number {
    return this.lastGiftTotalAmount;
  }

  getLastSyncedGrants(): CanonicalGrantApplication[] {
    return [...this.lastSyncedGrants];
  }
}
