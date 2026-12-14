import { api } from '../client';
import type {
  ColumnSchema,
  RowData,
} from '../../features/grants/components/BrandedGrid/brandedGridTypes';

/**
 * Data module for grant data tables (`grant_data_tables`).
 *
 * One row per `data_table` section (UNIQUE on section_id, enforced by the
 * Wave 3 migration). Reads and writes run through the user-session client under
 * RLS: every policy is gated by `nonprofit_team` membership on `nonprofit_id`,
 * so the signed-in user is the authority. There is NO service-role path here.
 *
 * Writes are idempotent: `upsert(record)` conflicts on `section_id`, so saving
 * the same section repeatedly updates the single backing row rather than
 * inserting duplicates. The caller supplies the org tenancy (`application_id`,
 * `nonprofit_id`) so the RLS insert/update check passes. Nothing in this module
 * reads tier, payment, or partnership signals.
 *
 * Interim types: `grant_data_tables` exists in the DB (foundation migration)
 * but is not in the generated `Database` type yet, so the structurally-typed
 * query-builder views below avoid `any`. Replace with
 * `Database['public']['Tables']['grant_data_tables']['Row']` once
 * `npm run types:supabase` has run.
 */

/** Interim row type for `grant_data_tables`. */
export interface GrantDataTableRow {
  id: string;
  section_id: string;
  application_id: string;
  /** Org PK (text in the DB), not uuid. */
  nonprofit_id: string;
  title: string | null;
  columns: ColumnSchema[];
  rows: RowData[];
  template_key: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Fields the workspace supplies when persisting a section's table. */
export interface UpsertGrantDataTableInput {
  section_id: string;
  application_id: string;
  nonprofit_id: string;
  columns: ColumnSchema[];
  rows: RowData[];
  template_key?: string | null;
  title?: string | null;
}

export interface GrantDataTableResult {
  data: GrantDataTableRow | null;
  error: { message: string } | null;
}

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * table. Localized casts only (no `any`); remove when the generated type lands.
 */
interface DataTableMaybeSingle {
  maybeSingle(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface DataTableSingle {
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface DataTableSelectEq {
  eq(column: string, value: string): DataTableMaybeSingle;
}
interface DataTableUpsert {
  select(columns: string): DataTableSingle;
}
interface DataTableTable {
  select(columns: string): DataTableSelectEq;
  upsert(values: Record<string, unknown>, options: { onConflict: string }): DataTableUpsert;
}
interface DataTablesClient {
  from(table: string): DataTableTable;
}

const TABLE = 'grant_data_tables';

const DATA_TABLE_COLUMNS =
  'id, section_id, application_id, nonprofit_id, title, columns, rows, template_key, updated_by, created_at, updated_at';

function asRow(data: unknown): GrantDataTableRow | null {
  return data && typeof data === 'object' ? (data as GrantDataTableRow) : null;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): DataTablesClient {
  return api.supabase as unknown as DataTablesClient;
}

/**
 * The data table for one section (read under RLS, org-membership scoped).
 * Returns `{ data: null }` when none exists yet, when signed out, or when no
 * section id is given — the workspace treats null as "empty, not yet created".
 */
export async function getGrantDataTable(sectionId: string): Promise<GrantDataTableResult> {
  const userId = await currentUserId();
  if (!userId || !sectionId) return { data: null, error: null };
  const res = await client()
    .from(TABLE)
    .select(DATA_TABLE_COLUMNS)
    .eq('section_id', sectionId)
    .maybeSingle();
  return { data: asRow(res.data), error: res.error };
}

/**
 * Idempotent upsert of one section's table (conflict on `section_id`). Stamps
 * `updated_by` with the current `auth.uid()` so the RLS check passes. Returns an
 * error without writing when signed out.
 */
export async function upsertGrantDataTable(
  input: UpsertGrantDataTableInput,
): Promise<GrantDataTableResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .upsert(
      {
        section_id: input.section_id,
        application_id: input.application_id,
        nonprofit_id: input.nonprofit_id,
        title: input.title ?? null,
        columns: input.columns,
        rows: input.rows,
        template_key: input.template_key ?? null,
        updated_by: userId,
      },
      { onConflict: 'section_id' },
    )
    .select(DATA_TABLE_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

export const grantDataTablesApi = {
  get: getGrantDataTable,
  upsert: upsertGrantDataTable,
};
