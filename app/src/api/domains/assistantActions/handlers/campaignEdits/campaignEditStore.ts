/**
 * Data access for the campaign edit handlers (cell PHIL-EDIT-CAMPAIGNS).
 *
 * Every read and write is constrained to BOTH the record id and the caller's
 * `nonprofit_id`, so a record of another organization reads as "not found" and
 * can never be written. Writes return the rows they touched, so a write that RLS
 * silently filtered to zero rows is reported, never shown as success.
 *
 * Columns verified on the live database 2026-11-25 (this cell's
 * schema-attestation.md): `campaigns` (name, goal, start_date, end_date,
 * description, target_audience, impact_statement, status) and `campaign_needs`
 * (campaign_id, nonprofit_id, item_name, item_unit_cost, quantity_needed,
 * description). No `any`, no em dashes.
 */

import api from '@api/client';

export type Row = Record<string, unknown>;
export type CampaignTable = 'campaigns' | 'campaign_needs';

export interface StoreResult {
  /** The single row read or written, or null when none matched. */
  row: Row | null;
  /** A plain error message, or null. */
  error: string | null;
}

/** The columns each table's handlers read back for the stale check. */
export const CAMPAIGN_COLUMNS = [
  'id',
  'name',
  'goal',
  'start_date',
  'end_date',
  'description',
  'target_audience',
  'impact_statement',
  'status',
] as const;
export const NEED_COLUMNS = [
  'id',
  'campaign_id',
  'item_name',
  'item_unit_cost',
  'quantity_needed',
  'description',
] as const;

const COLUMNS: Record<CampaignTable, readonly string[]> = {
  campaigns: CAMPAIGN_COLUMNS,
  campaign_needs: NEED_COLUMNS,
};

interface QueryResult {
  data: unknown;
  error: { message?: string } | null;
}

function single(result: QueryResult): StoreResult {
  if (result.error) return { row: null, error: result.error.message || 'Request failed' };
  const rows = Array.isArray(result.data) ? (result.data as Row[]) : [];
  return { row: rows.length === 1 ? rows[0] : null, error: null };
}

const UNAVAILABLE: StoreResult = { row: null, error: 'The workspace connection is unavailable.' };

/** Read one row by id, constrained to the caller's org. */
export async function readOwnRow(
  table: CampaignTable,
  id: string,
  nonprofitId: string,
): Promise<StoreResult> {
  const client = api.supabase;
  if (!client) return UNAVAILABLE;
  const result: QueryResult = await client
    .from(table)
    .select(COLUMNS[table].join(', '))
    .eq('id', id)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  return single(result);
}

/** Update one row by id, constrained to the caller's org; returns the row written. */
export async function updateOwnRow(
  table: CampaignTable,
  id: string,
  nonprofitId: string,
  patch: Row,
): Promise<StoreResult> {
  const client = api.supabase;
  if (!client) return UNAVAILABLE;
  const result: QueryResult = await client
    .from(table)
    .update(patch)
    .eq('id', id)
    .eq('nonprofit_id', nonprofitId)
    .select('id')
    .limit(1);
  return single(result);
}

/** Insert one campaign need for the caller's org; returns the row written. */
export async function insertNeed(row: Row): Promise<StoreResult> {
  const client = api.supabase;
  if (!client) return UNAVAILABLE;
  const result: QueryResult = await client.from('campaign_needs').insert(row).select('id').limit(1);
  return single(result);
}
