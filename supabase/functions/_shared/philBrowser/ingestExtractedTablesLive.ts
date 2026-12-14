/**
 * Live Postgres writer for extracted browser HTML tables (service-role client).
 * Persists MealConnect `organization` + `inventory_flow` and Submittable `grant`
 * records idempotently with browser job provenance. No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { CanonicalGrantApplication } from '../adapters/mappers/canonicalGrants.ts';
import type { RowContext } from '../adapters/mappers/rows.ts';
import { persistGrantApplications, type SbClient } from '../adapters/specDrivenGrantPersistence.ts';
import type { CanonicalRecord } from '../canonical/mod.ts';
import { isRecord } from './guards.ts';
import {
  ingestExtractedBrowserTables,
  type BrowserTableIngestInput,
  type BrowserTableIngestSummary,
  type BrowserTableWriter,
} from './ingestExtractedTables.ts';

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const parsed = Number(v.replace(/[$,\s]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

function sanitizeSiteToken(raw: string): string {
  return raw
    .replace(/[|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveInventoryDonorSite(values: Record<string, unknown>): string | null {
  const candidate =
    str(values.counterparty_name) ??
    str(values.donor_site) ??
    str(values.location_name) ??
    str(values.location) ??
    str(values.notes);
  if (!candidate) return null;
  const cleaned = sanitizeSiteToken(candidate);
  return cleaned.length > 0 ? cleaned : null;
}

export function parseDonorSiteFromValuationBasis(basis: unknown): string | null {
  if (typeof basis !== 'string') return null;
  const match = /(?:^|\|)site:([^|]+)/.exec(basis);
  const site = match?.[1]?.trim() ?? '';
  return site.length > 0 ? site : null;
}

function dedupeByExternalId(records: readonly CanonicalRecord[]): CanonicalRecord[] {
  const seen = new Map<string, CanonicalRecord>();
  for (const r of records) seen.set(String(r.external_id), r);
  return [...seen.values()];
}

function toCanonicalGrant(rec: CanonicalRecord): CanonicalGrantApplication {
  const v = rec.values;
  return {
    external_id: String(rec.external_id),
    funder_name: str(v.funder_name) ?? 'Unknown Funder',
    opportunity_title: str(v.opportunity_title) ?? str(v.funder_name) ?? 'Grant Application',
    status: str(v.status) ?? 'submitted',
    amount_requested: num(v.amount_requested) ?? undefined,
    amount_awarded: num(v.amount_awarded) ?? undefined,
    submitted_at: str(v.submitted_at) ?? undefined,
    decided_at: str(v.decision_at) ?? undefined,
    deadline: str(v.report_due_at) ?? undefined,
    period_start: str(v.period_start) ?? undefined,
    period_end: str(v.period_end) ?? undefined,
    source_updated_at: str(v.source_updated_at) ?? undefined,
  };
}

/** Live Postgres writer for extracted browser tables (service-role client). */
export function createLiveBrowserTableWriter(db: SupabaseClient): BrowserTableWriter {
  return {
    async upsertOrganizations(nonprofitId, provider, records, provenance) {
      if (records.length === 0) return 0;
      const unique = dedupeByExternalId(records);
      const existing = await db
        .from('crm_contacts')
        .select('id, raw_data')
        .eq('nonprofit_id', nonprofitId)
        .eq('entity_type', 'organization');
      const byExt = new Map<string, string>();
      if (!existing.error && Array.isArray(existing.data)) {
        for (const row of existing.data) {
          if (!isRecord(row) || typeof row.id !== 'string') continue;
          const raw = isRecord(row.raw_data) ? row.raw_data : null;
          if (!raw || str(raw.source_system) !== provider) continue;
          const ext = str(raw.browser_external_id);
          if (ext) byExt.set(ext, row.id);
        }
      }
      let written = 0;
      for (const rec of unique) {
        const orgName = str(rec.values.name) ?? `Organization ${rec.external_id}`;
        const row = {
          nonprofit_id: nonprofitId,
          entity_type: 'organization',
          org_name: orgName,
          address_city: str(rec.values.address_city),
          address_state: str(rec.values.address_state),
          connector_id: provenance.connectorId,
          tags: [`source:${provider}`],
          raw_data: {
            source_system: provider,
            browser_external_id: String(rec.external_id),
            canonical: rec.values,
            provenance,
          },
          updated_at: provenance.observedAt,
        };
        const exId = byExt.get(String(rec.external_id));
        const res = exId
          ? await db.from('crm_contacts').update(row).eq('id', exId).eq('nonprofit_id', nonprofitId)
          : await db.from('crm_contacts').insert(row);
        if (res.error) throw new Error(`crm_contacts write failed: ${res.error.message}`);
        written += 1;
      }
      return written;
    },

    async upsertInventoryFlows(nonprofitId, provider, records, provenance) {
      if (records.length === 0) return 0;
      const unique = dedupeByExternalId(records);
      const extIds = unique.map((r) => String(r.external_id));
      const existing = await db
        .from('contributed_inventory')
        .select('id, external_id')
        .eq('nonprofit_id', nonprofitId)
        .eq('source_system', provider)
        .in('external_id', extIds);
      const byExt = new Map<string, string>();
      if (!existing.error && Array.isArray(existing.data)) {
        for (const row of existing.data) {
          if (isRecord(row) && typeof row.id === 'string' && typeof row.external_id === 'string') {
            byExt.set(row.external_id, row.id);
          }
        }
      }
      let written = 0;
      let insertedCount = 0;
      let insertedQuantity = 0;
      let insertedValue = 0;
      for (const rec of unique) {
        const occurredAt = str(rec.values.occurred_at) ?? provenance.observedAt;
        const donorSite = resolveInventoryDonorSite(rec.values);
        const quantity = num(rec.values.quantity) ?? 0;
        const totalValue = num(rec.values.estimated_value) ?? 0;
        const row = {
          nonprofit_id: nonprofitId,
          tenant_id: nonprofitId,
          as_of_date: occurredAt.slice(0, 10),
          category: str(rec.values.category) ?? 'food_rescue',
          quantity,
          unit_of_measure: str(rec.values.unit) ?? 'pounds',
          total_value: totalValue,
          valuation_basis: `browser_sync:${provider}:${provenance.jobId}${donorSite ? `|site:${donorSite}` : ''}`,
          source_system: provider,
          source_record_id: String(rec.external_id),
          external_id: String(rec.external_id),
          connector_id: provenance.connectorId,
          updated_at: provenance.observedAt,
        };
        const exId = byExt.get(String(rec.external_id));
        const res = exId
          ? await db
              .from('contributed_inventory')
              .update(row)
              .eq('id', exId)
              .eq('nonprofit_id', nonprofitId)
          : await db.from('contributed_inventory').insert(row);
        if (res.error) throw new Error(`contributed_inventory write failed: ${res.error.message}`);
        written += 1;
        if (!exId) {
          insertedCount += 1;
          insertedQuantity += quantity;
          insertedValue += totalValue;
        }
      }
      if (insertedCount > 0) {
        try {
          await db.from('audit_logs').insert({
            nonprofit_id: nonprofitId,
            action: `${provider}.inventory_synced`,
            status: 'completed',
            proposed_data: {
              provider,
              pickups_synced: insertedCount,
              total_quantity: Math.round(insertedQuantity * 100) / 100,
              total_value: Math.round(insertedValue * 100) / 100,
            },
            metadata: {
              writer: 'philBrowser.ingestExtractedTablesLive',
              job_id: provenance.jobId,
              session_id: provenance.sessionId,
            },
          });
        } catch {
          // Best-effort activity log for Home Since Last Visit; never fail ingest.
        }
      }
      return written;
    },

    async upsertGrants(nonprofitId, provider, records, provenance) {
      if (records.length === 0) return 0;
      const canonical = dedupeByExternalId(records).map(toCanonicalGrant);
      const ctx: RowContext = {
        nonprofitId,
        connectorId: provenance.connectorId ?? provenance.jobId,
        runId: provenance.jobId,
        now: provenance.observedAt,
      };
      await persistGrantApplications(db as unknown as SbClient, ctx, provider, canonical);
      return canonical.length;
    },
  };
}

export function createLiveBrowserTableIngester(
  db: SupabaseClient,
): (input: BrowserTableIngestInput) => Promise<BrowserTableIngestSummary> {
  const writer = createLiveBrowserTableWriter(db);
  return (input) => ingestExtractedBrowserTables(input, writer);
}
