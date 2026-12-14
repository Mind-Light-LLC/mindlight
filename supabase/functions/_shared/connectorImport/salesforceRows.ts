/**
 * Page-scoped Postgres batch writers for Salesforce 200k-row chunked imports.
 *
 * Writes `campaigns`, `crm_contacts` (via `writeContactRows`), and `donations`
 * one page at a time so memory stays O(page) flat, while quarantining malformed
 * rows into `errors` with `{ external_id, phase, message }`. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { CanonicalConstituent } from '../adapters/mappers/canonical.ts';
import { constituentRow, type RowContext } from '../adapters/mappers/rows.ts';
import { TRANSFORMS } from '../connectors/transforms.ts';
import {
  type ContactRowsClient,
  planContactRowWrites,
  writeContactRows,
} from '../importIdentity.ts';
import type { QuarantinedRecord } from './types.ts';

const ROLLUP_COLS = ['total_given', 'gift_count', 'first_gift_date', 'last_gift_date'];

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

export async function writeSalesforceCampaignBatch(
  client: SupabaseClient,
  nonprofitId: string,
  connectorId: string,
  nowIso: string,
  records: unknown[],
): Promise<{ written: number; quarantined: QuarantinedRecord[] }> {
  const quarantined: QuarantinedRecord[] = [];
  const valid: Array<{ extId: string; name: string; active: boolean }> = [];
  for (const raw of records) {
    const r = asObj(raw);
    const extId = str(r.Id);
    const name = str(r.Name);
    if (!extId || !name) {
      quarantined.push({
        external_id: extId ?? 'missing_id',
        phase: 'campaigns',
        message: !extId ? 'Campaign row is missing Id' : 'Campaign row is missing Name',
      });
      continue;
    }
    valid.push({ extId, name, active: r.IsActive !== false });
  }
  if (!valid.length) return { written: 0, quarantined };

  const { data: existingRows, error: selErr } = await client
    .from('campaigns')
    .select('id, creation_context')
    .eq('nonprofit_id', nonprofitId)
    .in(
      'creation_context->>external_id',
      valid.map((v) => v.extId),
    );
  if (selErr) throw new Error(`Salesforce campaign lookup failed: ${selErr.message}`);
  const byExt = new Map<string, Record<string, unknown>>();
  for (const row of Array.isArray(existingRows) ? existingRows : []) {
    const ro = asObj(row);
    const ext = str(asObj(ro.creation_context).external_id);
    if (ext && ro.id) byExt.set(ext, ro);
  }

  const inserts: Array<Record<string, unknown>> = [];
  for (const c of valid) {
    const ex = byExt.get(c.extId);
    const payload = {
      name: c.name,
      status: c.active ? 'active' : 'archived',
      creation_context: {
        ...asObj(ex?.creation_context),
        source_connector_id: connectorId,
        source_provider: 'salesforce',
        external_id: c.extId,
      },
      updated_at: nowIso,
    };
    if (ex?.id) {
      const { error } = await client
        .from('campaigns')
        .update(payload)
        .eq('id', String(ex.id))
        .eq('nonprofit_id', nonprofitId);
      if (error) throw new Error(`Salesforce campaign update failed: ${error.message}`);
    } else {
      inserts.push({ nonprofit_id: nonprofitId, ...payload });
    }
  }
  if (inserts.length > 0) {
    const { error } = await client.from('campaigns').insert(inserts);
    if (error) throw new Error(`Salesforce campaign insert failed: ${error.message}`);
  }
  return { written: valid.length, quarantined };
}

export async function writeSalesforceContactBatch(
  client: SupabaseClient,
  ctx: RowContext,
  records: unknown[],
): Promise<{ written: number; quarantined: QuarantinedRecord[] }> {
  const quarantined: QuarantinedRecord[] = [];
  const rows: Record<string, unknown>[] = [];
  const extIds: string[] = [];

  for (const raw of records) {
    const r = asObj(raw);
    const extId = str(r.Id);
    if (!extId) {
      quarantined.push({
        external_id: 'missing_id',
        phase: 'contacts',
        message: 'Contact row is missing Id',
      });
      continue;
    }
    const rawEmail = str(r.Email);
    const normEmail = rawEmail ? (TRANSFORMS.normalizeEmail(rawEmail, {}) as string | null) : null;
    if (rawEmail && !normEmail) {
      quarantined.push({
        external_id: extId,
        phase: 'contacts',
        message: `Invalid Contact Email '${rawEmail}'`,
      });
      continue;
    }
    const constituent: CanonicalConstituent = {
      external_id: extId,
      entity_type: 'person',
      first_name: str(r.FirstName) ?? 'Unknown',
      last_name: str(r.LastName) ?? 'Contact',
      email: normEmail ?? undefined,
      phone: str(r.Phone),
      address_line1: str(r.MailingStreet),
      address_city: str(r.MailingCity),
      address_state: str(r.MailingState),
      address_zip: str(r.MailingPostalCode),
      source_updated_at:
        (TRANSFORMS.isoTimestamp(r.LastModifiedDate, {}) as string | null) ?? undefined,
      source_record: r,
    };
    const row = constituentRow(constituent, ctx, 'salesforce');
    for (const col of ROLLUP_COLS) delete row[col];
    rows.push(row);
    extIds.push(extId);
  }

  if (rows.length > 0) {
    const { data: knownRows, error } = await client
      .from('crm_contacts')
      .select('id, external_id:raw_data->>external_id')
      .eq('nonprofit_id', ctx.nonprofitId)
      .eq('connector_id', ctx.connectorId)
      .in('raw_data->>external_id', extIds);
    if (error) throw new Error(`Salesforce contact lookup failed: ${error.message}`);
    const existing = new Map<string, string>();
    for (const kr of Array.isArray(knownRows) ? knownRows : []) {
      const ko = asObj(kr);
      const id = str(ko.id);
      const ext = str(ko.external_id);
      if (id && ext) existing.set(ext, id);
    }
    const plan = planContactRowWrites(
      rows,
      (row) => str(asObj(row.raw_data).external_id) ?? null,
      existing,
    );
    await writeContactRows(client as unknown as ContactRowsClient, plan, 'Salesforce');
  }
  return { written: rows.length, quarantined };
}

export async function writeSalesforceOpportunityBatch(
  client: SupabaseClient,
  ctx: RowContext,
  records: unknown[],
): Promise<{ written: number; amountDelta: number; quarantined: QuarantinedRecord[] }> {
  const quarantined: QuarantinedRecord[] = [];
  const donationRows: Array<Record<string, unknown>> = [];
  let amountDelta = 0;

  for (const raw of records) {
    const o = asObj(raw);
    const extId = str(o.Id);
    if (!extId) {
      quarantined.push({
        external_id: 'missing_id',
        phase: 'opportunities',
        message: 'Opportunity row is missing Id',
      });
      continue;
    }
    const closeDateRaw = str(o.CloseDate);
    const closeIso = closeDateRaw
      ? (TRANSFORMS.isoTimestamp(closeDateRaw, {}) as string | null)
      : null;
    if (!closeDateRaw || !closeIso) {
      quarantined.push({
        external_id: extId,
        phase: 'opportunities',
        message: `Opportunity missing or invalid CloseDate '${closeDateRaw ?? ''}'`,
      });
      continue;
    }
    const parsedAmount =
      o.Amount === null || o.Amount === undefined
        ? null
        : (TRANSFORMS.parseAmount(o.Amount, {}) as number | null);
    if (parsedAmount === null || parsedAmount < 0) {
      quarantined.push({
        external_id: extId,
        phase: 'opportunities',
        message: `Opportunity has invalid Amount '${String(o.Amount ?? '')}'`,
      });
      continue;
    }
    amountDelta += parsedAmount;
    donationRows.push({
      nonprofit_id: ctx.nonprofitId,
      connector_id: ctx.connectorId,
      external_id: extId,
      amount: parsedAmount,
      donor_name: str(asObj(o.Account).Name) ?? str(o.Name) ?? 'SF Account',
      status: str(o.StageName) === 'Closed Won' ? 'completed' : 'pending',
      source: 'salesforce',
      campaign: str(asObj(o.Campaign).Name) ?? null,
      received_date: closeDateRaw.slice(0, 10),
      created_at: closeIso,
      last_sync_run_id: ctx.runId,
      raw_data: o,
    });
  }

  if (donationRows.length > 0) {
    const { error } = await client
      .from('donations')
      .upsert(donationRows, { onConflict: 'nonprofit_id,connector_id,external_id' });
    if (error) throw new Error(`Salesforce opportunity upsert failed: ${error.message}`);
  }
  return {
    written: donationRows.length,
    amountDelta: Math.round(amountDelta * 100) / 100,
    quarantined,
  };
}
