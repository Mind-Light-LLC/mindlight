/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * MondayAdapter: Live GraphQL v2 connector for Monday.com Work OS.
 *
 * Authenticates via `POST https://api.monday.com/v2` (`API-Version: 2024-10`)
 * through `fetchNoRedirect`, walks `items_page` cursors across all accessible
 * boards, honors HTTP `429` (`Retry-After`) and GraphQL `ComplexityException`
 * backoff via `decideRetry`, quarantines malformed items without silent loss,
 * and reconciles `synced + quarantined` against upfront `source_totals` with
 * `countTolerance: 0`. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { BaseAdapter } from './BaseAdapter.ts';
import type { ConnectorSyncResult } from '../connectorContract.ts';
import { computeReconciliation } from '../connectorGovernance.ts';
import { MAX_PAGES } from '../connectors/runtime/paging.ts';
import { decideRetry, parseRetryAfter } from '../connectors/runtime/retry.ts';
import {
  cleanMondayApiKey,
  fetchMondayBoardsManifest,
  fetchMondayItemsPage,
  fetchMondayViewer,
  MONDAY_PAGE_LIMIT,
  projectMondayBoardItems,
  type MondayRequestDeps,
} from '../connectorImport/mondayGraphql.ts';
import type { QuarantinedRecord } from '../connectorImport/types.ts';
import type { CanonicalConstituent } from './mappers/canonical.ts';
import type { CanonicalGrantApplication } from './mappers/canonicalGrants.ts';
import type { RowContext } from './mappers/rows.ts';
import { asObj, buildVaultConnectMeta } from './specDrivenMapping.ts';
import {
  markConnectorDisconnected,
  persistGrantApplications,
  readConnectorSnapshot,
} from './specDrivenGrantPersistence.ts';
import { persistContactsAndDonations } from './specDrivenPersistence.ts';

export class MondayAdapter extends BaseAdapter {
  protected override provider = 'monday' as const;
  protected override category = 'crm' as const;
  private readonly deps: MondayRequestDeps;

  constructor(
    provider: string,
    nonprofitId: string,
    supabase: SupabaseClient,
    deps: MondayRequestDeps = {},
  ) {
    super(provider, nonprofitId, supabase);
    this.deps = deps;
  }

  /**
   * Computes 429 Retry-After or backoff delay via shared connector runtime.
   */
  static computeRateLimitDelay(
    status: number,
    attempt: number,
    retryAfterHeader: string | null,
    nowMs: number,
  ) {
    const retryAfter = parseRetryAfter(retryAfterHeader, nowMs);
    return decideRetry({ status, attempt, retryAfter });
  }

  async connect(params: Record<string, unknown>): Promise<Record<string, unknown>> {
    const rawKey = typeof params.apiKey === 'string' ? cleanMondayApiKey(params.apiKey) : '';
    if (!rawKey) {
      throw new Error('Monday.com API token is required');
    }

    const viewer = await fetchMondayViewer(rawKey, this.deps);
    const now = this.now();
    const snap = await readConnectorSnapshot(this.supabase, this.nonprofitId, this.provider);
    const prevSettings = asObj(snap?.settings);
    const baseMeta = buildVaultConnectMeta(
      snap?.account_metadata,
      rawKey,
      params.userId,
      now,
      `Monday.com GraphQL v2 viewer verified (${viewer.accountName ?? viewer.userId})`,
    );
    const accountMetadata: Record<string, unknown> = {
      ...baseMeta,
      monday_user_id: viewer.userId,
      monday_user_name: viewer.userName,
      monday_user_email: viewer.userEmail,
      account_id: viewer.accountId,
      account_name: viewer.accountName,
      account_slug: viewer.accountSlug,
    };

    const connector = await this.saveCredentials(
      { apiKey: rawKey },
      {
        auth_type: 'api_key',
        category: 'crm',
        account_metadata: accountMetadata,
        ...(Object.keys(prevSettings).length > 0 ? { settings: prevSettings } : {}),
      },
    );

    return {
      connectorId: String(connector.id),
      status: 'connected',
      account: {
        id: viewer.accountId,
        name: viewer.accountName,
        slug: viewer.accountSlug,
      },
    };
  }

  async completeProviderAuth(params: Record<string, unknown>): Promise<Record<string, unknown>> {
    return await this.connect(params);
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
    const { data } = await this.supabase
      .from('integration_connectors')
      .select('*')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .maybeSingle();
    return data ? (data as Record<string, unknown>) : null;
  }

  async incrementalSync(params: Record<string, unknown>): Promise<ConnectorSyncResult> {
    return await this.fullSync(params);
  }

  async fullSync(_params: Record<string, unknown>): Promise<ConnectorSyncResult> {
    const connector = await this.requireSyncableConnector();
    const creds = await this.getCredentials();
    const apiKey = typeof creds.apiKey === 'string' ? cleanMondayApiKey(creds.apiKey) : '';
    if (!apiKey) {
      throw new Error('Monday.com API token is missing in Vault credentials');
    }

    const manifest = await fetchMondayBoardsManifest(apiKey, this.deps);
    let sourceTotals = { ...manifest.sourceTotals };
    const run = await this.startSyncRun('full', {
      mappingVersion: 'canonical-v1',
      sourceTotals,
    });

    try {
      const grants: CanonicalGrantApplication[] = [];
      const constituents: CanonicalConstituent[] = [];
      const quarantined: QuarantinedRecord[] = [];
      const warnings: string[] = [...manifest.retries.map((r) => `boards: ${r}`)];
      let quarantinedGrants = 0;
      let quarantinedContacts = 0;
      let pagesWalked = 0;
      let walkedGrantItems = 0;
      let walkedContactItems = 0;
      let lastCursorCheckpoint: Record<string, unknown> | null = null;

      for (const board of manifest.boards) {
        let cursor: string | null = null;
        let hasMore = true;
        while (hasMore) {
          if (pagesWalked >= MAX_PAGES) {
            warnings.push(
              `items_page: stopped at the ${MAX_PAGES}-page ceiling on board ${board.id}; sync is INCOMPLETE`,
            );
            lastCursorCheckpoint = { board_id: board.id, cursor };
            break;
          }
          const page = await fetchMondayItemsPage(
            apiKey,
            board.id,
            cursor,
            MONDAY_PAGE_LIMIT,
            this.deps,
          );
          pagesWalked += 1;
          for (const retryReason of page.retries) {
            warnings.push(`board ${board.id}: ${retryReason}`);
          }
          if (board.kind === 'grant') walkedGrantItems += page.items.length;
          else walkedContactItems += page.items.length;

          const projected = projectMondayBoardItems(board, page.items);
          grants.push(...projected.grants);
          constituents.push(...projected.constituents);
          quarantined.push(...projected.quarantined);
          if (board.kind === 'grant') quarantinedGrants += projected.quarantined.length;
          else quarantinedContacts += projected.quarantined.length;

          cursor = page.nextCursor;
          hasMore = cursor !== null && page.items.length > 0;
        }
        if (pagesWalked >= MAX_PAGES) break;
      }

      // When a board omitted `items_count` in its header, reconcile against walked totals.
      const totalWalked = walkedGrantItems + walkedContactItems;
      if (sourceTotals.items === 0 && totalWalked > 0) {
        sourceTotals = {
          items: totalWalked,
          grants: walkedGrantItems,
          contacts: walkedContactItems,
        };
      }

      const now = this.now();
      const ctx: RowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: String(run.id),
        now,
      };

      const grantsSynced = await persistGrantApplications(this.supabase, ctx, 'monday', grants);
      const { contacts: contactsSynced } = await persistContactsAndDonations({
        supabase: this.supabase,
        ctx,
        source: 'monday',
        constituents,
        gifts: [],
      });

      const canonicalTotals = {
        items: grantsSynced + contactsSynced + quarantined.length,
        grants: grantsSynced + quarantinedGrants,
        contacts: contactsSynced + quarantinedContacts,
      };
      const reconciliation = computeReconciliation({
        sourceTotals,
        canonicalTotals,
        countTolerance: 0,
      });

      if (quarantined.length > 0) {
        warnings.push(
          `Quarantined ${quarantined.length} malformed Monday.com item(s) with explicit reasons.`,
        );
      }

      const completeForLedger: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: String(run.id),
        synced: {
          items: grantsSynced + contactsSynced,
          grants: grantsSynced,
          contacts: contactsSynced,
        },
        sourceTotals,
        canonicalTotals,
        reconciliation,
        ...(warnings.length > 0 ? { warnings } : {}),
        ...(lastCursorCheckpoint ? { cursor: lastCursorCheckpoint } : {}),
      };

      await this.completeSyncRun(String(run.id), {
        provider: this.provider,
        connectorId: connector.id,
        runId: String(run.id),
        synced: completeForLedger.synced,
        ...(warnings.length > 0 ? { warnings } : {}),
        ...(lastCursorCheckpoint ? { cursor: lastCursorCheckpoint } : {}),
      });
      const finalStatus = reconciliation.status === 'passed' ? 'success' : 'degraded';
      await this.supabase
        .from('integration_sync_runs')
        .update({
          status: finalStatus,
          source_totals: sourceTotals,
          canonical_totals: canonicalTotals,
          reconciliation,
          ...(quarantined.length > 0 ? { errors: quarantined } : {}),
        })
        .eq('id', run.id);
      await this.supabase
        .from('integration_connectors')
        .update({
          status: finalStatus === 'success' ? 'connected' : 'degraded',
          latest_reconciliation: reconciliation,
          latest_error_count: quarantined.length,
          updated_at: now,
        })
        .eq('id', connector.id)
        .eq('nonprofit_id', this.nonprofitId);

      return {
        ...completeForLedger,
        ...(quarantined.length > 0 ? { errors: quarantined } : {}),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.failSyncRun(String(run.id), msg);
      throw err;
    }
  }
}
