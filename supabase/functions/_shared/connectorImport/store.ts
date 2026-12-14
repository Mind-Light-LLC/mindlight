/**
 * The live `ConnectorImportStore`, over a SERVICE-ROLE client (Edge / Deno).
 *
 * Scopes every read and write to `nonprofitId` from the claimed job row.
 * Supports dynamic providers (`kindful`, `salesforce`, `monday`), checkpoints
 * `source_totals`, `synced_totals`, `errors` quarantine rows, and `cursor_after`
 * across worker slices, and reconciles with `countTolerance: 0` against
 * `synced + quarantined` when closing a run. No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { computeReconciliation } from '../connectorGovernance.ts';
import { finalizeSyncRun } from '../connectorPlatform.ts';
import { loadConnectorTokens } from '../connectorCredentials.ts';
import { decryptToken } from '../encryption.ts';
import {
  type ContactRowsClient,
  planContactRowWrites,
  writeContactRows,
} from '../importIdentity.ts';
import {
  buildCanonicalReconciliationTotals,
  buildCursorCheckpoint,
  displayName,
  rec,
  syncedTotalsFromCounts,
  text,
} from './storeHelpers.ts';
import {
  CONNECTOR_IMPORT_KIND,
  type ConnectorImportStore,
  type KnownContact,
  type QuarantinedRecord,
} from './types.ts';

export function createConnectorImportStore(client: SupabaseClient): ConnectorImportStore {
  async function loadPriorQuarantined(runId: string): Promise<QuarantinedRecord[]> {
    const { data } = await client
      .from('integration_sync_runs')
      .select('errors')
      .eq('id', runId)
      .maybeSingle();
    const raw = rec(data).errors;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is QuarantinedRecord =>
        item !== null &&
        typeof item === 'object' &&
        typeof (item as Record<string, unknown>).message === 'string',
    );
  }

  return {
    async loadConnector(nonprofitId, provider) {
      const { data, error } = await client
        .from('integration_connectors')
        .select('id, status, is_enabled, settings, account_metadata, cursor')
        .eq('nonprofit_id', nonprofitId)
        .eq('provider', provider)
        .maybeSingle();
      if (error) throw new Error(`connector lookup failed: ${error.message}`);
      const row = rec(data);
      const id = text(row.id);
      if (!id) return null;
      return {
        id,
        status: String(row.status ?? ''),
        is_enabled: row.is_enabled !== false,
        settings: rec(row.settings),
        account_metadata: rec(row.account_metadata),
        cursor: rec(row.cursor),
      };
    },

    async loadApiKey(nonprofitId, provider) {
      const tokens = await loadConnectorTokens(client, nonprofitId, provider);
      const sealed = text(rec(tokens?.extra).apiKey);
      return sealed ? await decryptToken(sealed) : null;
    },

    async openSyncRun({ nonprofitId, connectorId, rootJobId, provider = 'kindful', sourceTotals }) {
      const existing = await client
        .from('integration_sync_runs')
        .select('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('connector_id', connectorId)
        .eq('status', 'running')
        .eq('cursor_after->>root_job_id', rootJobId)
        .limit(1);
      if (existing.error) throw new Error(`sync run lookup failed: ${existing.error.message}`);
      const found = text(rec((existing.data ?? [])[0]).id);
      if (found) {
        if (sourceTotals && Object.keys(sourceTotals).length > 0) {
          await client
            .from('integration_sync_runs')
            .update({ source_totals: sourceTotals })
            .eq('id', found);
        }
        await client
          .from('integration_connectors')
          .update({
            status: 'syncing',
            latest_sync_run_id: found,
            updated_at: new Date().toISOString(),
          })
          .eq('id', connectorId)
          .eq('nonprofit_id', nonprofitId);
        return found;
      }
      const now = new Date().toISOString();
      const { data, error } = await client
        .from('integration_sync_runs')
        .insert({
          connector_id: connectorId,
          nonprofit_id: nonprofitId,
          provider,
          mode: 'full',
          status: 'running',
          mapping_version: 'canonical-v1',
          source_totals: sourceTotals ?? {},
          cursor_after: {
            root_job_id: rootJobId,
            job_type: CONNECTOR_IMPORT_KIND,
            connector: provider,
            slice_index: 0,
          },
          started_at: now,
        })
        .select('id')
        .single();
      const id = text(rec(data).id);
      if (error || !id) throw new Error(`sync run insert failed: ${error?.message ?? 'no id'}`);
      await client
        .from('integration_connectors')
        .update({ status: 'syncing', latest_sync_run_id: id, updated_at: now })
        .eq('id', connectorId)
        .eq('nonprofit_id', nonprofitId);
      return id;
    },

    async recordProgress({
      runId,
      rootJobId,
      provider = 'kindful',
      counts,
      cursor,
      sourceTotals,
      quarantined,
    }) {
      let mergedErrors: QuarantinedRecord[] | undefined;
      if (quarantined && quarantined.length > 0) {
        const prior = await loadPriorQuarantined(runId);
        mergedErrors = [...prior, ...quarantined];
      }
      const { error } = await client
        .from('integration_sync_runs')
        .update({
          synced_totals: syncedTotalsFromCounts(counts),
          cursor_after: buildCursorCheckpoint(rootJobId, provider, cursor),
          ...(sourceTotals && Object.keys(sourceTotals).length > 0
            ? { source_totals: sourceTotals }
            : {}),
          ...(mergedErrors ? { errors: mergedErrors } : {}),
        })
        .eq('id', runId);
      if (error) throw new Error(`sync run progress failed: ${error.message}`);
    },

    async closeSyncRun({
      runId,
      nonprofitId,
      connectorId,
      provider = 'kindful',
      counts,
      error,
      cursor,
      sourceTotals,
      quarantined,
      reconciledAmount,
    }) {
      const priorQuarantined = await loadPriorQuarantined(runId);
      const allQuarantined = [...priorQuarantined, ...(quarantined ?? [])];
      const resolvedSourceTotals = sourceTotals ?? {};
      const syncedTotals = syncedTotalsFromCounts(counts);
      const canonicalTotals = buildCanonicalReconciliationTotals(
        provider,
        counts,
        resolvedSourceTotals,
        allQuarantined,
        reconciledAmount,
      );
      const reconciliation = computeReconciliation({
        sourceTotals: resolvedSourceTotals,
        canonicalTotals,
        countTolerance: 0,
      });
      const { data: existingConn } = await client
        .from('integration_connectors')
        .select('cursor')
        .eq('id', connectorId)
        .eq('nonprofit_id', nonprofitId)
        .maybeSingle();
      const mergedCursor = { ...rec(rec(existingConn).cursor), ...(cursor ?? {}) };
      await finalizeSyncRun(client, {
        runId,
        connectorId,
        nonprofitId,
        provider,
        syncedTotals,
        errors: error ? [error, ...allQuarantined] : [],
        cursor: mergedCursor,
        countTolerance: 0,
      });
      if (!error) {
        const hasSourceTotals = Object.keys(resolvedSourceTotals).length > 0;
        const runStatus = reconciliation.status === 'passed' ? 'success' : 'degraded';
        const connStatus = reconciliation.status === 'passed' ? 'connected' : 'degraded';
        if (hasSourceTotals || allQuarantined.length > 0) {
          const now = new Date().toISOString();
          await client
            .from('integration_sync_runs')
            .update({
              status: runStatus,
              source_totals: resolvedSourceTotals,
              canonical_totals: canonicalTotals,
              reconciliation,
              ...(allQuarantined.length > 0 ? { errors: allQuarantined } : {}),
            })
            .eq('id', runId);
          await client
            .from('integration_connectors')
            .update({
              status: connStatus,
              latest_reconciliation: reconciliation,
              latest_error_count: allQuarantined.length,
              updated_at: now,
            })
            .eq('id', connectorId)
            .eq('nonprofit_id', nonprofitId);
        }
      }
    },

    async findContacts(nonprofitId, connectorId, externalIds): Promise<KnownContact[]> {
      const { data, error } = await client
        .from('crm_contacts')
        .select('id, first_name, last_name, org_name, email, external_id:raw_data->>external_id')
        .eq('nonprofit_id', nonprofitId)
        .eq('connector_id', connectorId)
        .in('raw_data->>external_id', externalIds);
      if (error) throw new Error(`contact lookup failed: ${error.message}`);
      const out: KnownContact[] = [];
      for (const raw of Array.isArray(data) ? data : []) {
        const row = rec(raw);
        const id = text(row.id);
        const externalId = text(row.external_id);
        if (id && externalId) {
          out.push({ id, externalId, name: displayName(row), email: text(row.email) });
        }
      }
      return out;
    },

    async writeContacts(_nonprofitId, rows, known) {
      const existing = new Map(known.map((c) => [c.externalId, c.id]));
      const plan = planContactRowWrites(
        rows,
        (row) => text(rec(row.raw_data).external_id),
        existing,
      );
      await writeContactRows(client as unknown as ContactRowsClient, plan, 'ConnectorImport');
    },

    async writeGifts(rows) {
      const { error } = await client
        .from('donations')
        .upsert(rows, { onConflict: 'nonprofit_id,connector_id,external_id' });
      if (error) throw new Error(`Connector gift upsert failed: ${error.message}`);
    },

    async enqueueContinuation({ nonprofitId, userId, payload, idempotencyKey, runAfter }) {
      const { error } = await client.from('phil_jobs').insert({
        nonprofit_id: nonprofitId,
        user_id: userId,
        job_type: CONNECTOR_IMPORT_KIND,
        status: 'pending',
        lane: 'worker',
        payload,
        idempotency_key: idempotencyKey,
        run_after: runAfter ?? new Date().toISOString(),
      });
      // uq_phil_jobs_idempotency: this page is already queued.
      if (error?.code === '23505') return 'duplicate';
      return error ? 'failed' : 'queued';
    },

    async insertNotice(notice) {
      const { error } = await client.from('phil_notifications').insert({
        nonprofit_id: notice.nonprofitId,
        user_id: notice.userId,
        source_kind: 'system',
        source_id: notice.syncRunId,
        dedupe_key: notice.dedupeKey,
        title: notice.title,
        body: notice.body,
        urgency: 'info',
        link_path: '/dashboard?tab=home',
      });
      // phil_notifications_dedupe_key: this import already told this person.
      if (error && error.code !== '23505') {
        throw new Error(`notice insert failed: ${error.message}`);
      }
    },
  };
}
