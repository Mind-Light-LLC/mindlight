/**
 * Scope-safe persistence for custom workspaces, Store rows, and card layouts.
 *
 * Every call is keyed by `workspaceScopeId` alone (a nonprofit id or a
 * principal id as text), so a board, foundation, corporate, donor, or
 * beneficiary account with a null nonprofit id reads and writes exactly like a
 * nonprofit does. Row level security on the three tables is the authority on
 * who may reach a scope; this module never widens a query beyond the scope it
 * was handed and always filters on it explicitly.
 */

import { api } from '../../client';
import { inferCsvStore } from './csvStoreInference';
import {
  CARD_LAYOUT_COLUMNS,
  STORE_ROW_COLUMNS,
  WORKSPACE_COLUMNS,
  mapCardLayoutRow,
  mapCustomWorkspaceRow,
  mapStoreRow,
  requireScopeId,
  slugifyWorkspaceLabel,
  toWorkspacePatchRecord,
} from './stakeholderWorkspacesRows';
import {
  StakeholderWorkspaceError,
  isCardSizeSpan,
  type CardLayoutInput,
  type CreateCustomWorkspaceInput,
  type CsvStoreImportResult,
  type InsertStoreRowInput,
  type StakeholderCardLayout,
  type StakeholderCustomWorkspace,
  type StakeholderStoreRow,
  type UpdateCustomWorkspaceInput,
} from './types';

export const WORKSPACES_TABLE = 'stakeholder_custom_workspaces';
export const STORE_ROWS_TABLE = 'stakeholder_store_rows';
export const CARD_LAYOUTS_TABLE = 'stakeholder_card_layouts';
export const CSV_IMPORT_CHUNK_SIZE = 500;

type DbScalar = string | number | boolean | null;
export type DbRecord = Record<string, unknown>;
export interface DbResult {
  data: unknown;
  error: { message: string } | null;
}

/** The narrow slice of the Supabase query builder this domain uses. */
export interface WorkspaceQueryBuilder extends PromiseLike<DbResult> {
  select(columns?: string): WorkspaceQueryBuilder;
  insert(values: DbRecord | DbRecord[]): WorkspaceQueryBuilder;
  update(values: DbRecord): WorkspaceQueryBuilder;
  upsert(values: DbRecord[], options: { onConflict: string }): WorkspaceQueryBuilder;
  eq(column: string, value: DbScalar): WorkspaceQueryBuilder;
  is(column: string, value: null): WorkspaceQueryBuilder;
  order(column: string, options?: { ascending?: boolean }): WorkspaceQueryBuilder;
  limit(count: number): WorkspaceQueryBuilder;
}

export interface StakeholderWorkspacesDb {
  from(table: string): WorkspaceQueryBuilder;
  auth: { getUser(): Promise<{ data: { user: { id: string } | null } }> };
}

function asRows(result: DbResult, action: string): unknown[] {
  if (result.error) {
    throw new StakeholderWorkspaceError('query_failed', `${action}: ${result.error.message}`);
  }
  if (result.data === null || result.data === undefined) return [];
  return Array.isArray(result.data) ? result.data : [result.data];
}

function firstRow(result: DbResult, action: string): unknown {
  const rows = asRows(result, action);
  if (rows.length === 0) {
    throw new StakeholderWorkspaceError('query_failed', `${action}: no row returned`);
  }
  return rows[0];
}

async function requireUserId(db: StakeholderWorkspacesDb): Promise<string> {
  const { data } = await db.auth.getUser();
  if (!data.user?.id) throw new StakeholderWorkspaceError('not_signed_in', 'Sign in to save.');
  return data.user.id;
}

export function createStakeholderWorkspacesApi(getDb: () => StakeholderWorkspacesDb) {
  const listCustomWorkspaces = async (
    workspaceScopeId: string | null | undefined,
  ): Promise<StakeholderCustomWorkspace[]> => {
    const scope = requireScopeId(workspaceScopeId);
    const result = await getDb()
      .from(WORKSPACES_TABLE)
      .select(WORKSPACE_COLUMNS)
      .eq('workspace_scope_id', scope)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(200);
    return asRows(result, 'list workspaces').map(mapCustomWorkspaceRow);
  };

  const createCustomWorkspace = async (
    input: CreateCustomWorkspaceInput,
  ): Promise<StakeholderCustomWorkspace> => {
    const scope = requireScopeId(input.workspaceScopeId);
    const label = input.label.trim();
    if (!label) throw new StakeholderWorkspaceError('invalid_input', 'A workspace needs a name.');
    const db = getDb();
    const userId = await requireUserId(db);
    const record: DbRecord = {
      workspace_scope_id: scope,
      scope_kind: input.scopeKind,
      slug: slugifyWorkspaceLabel(input.slug ?? label),
      label: label.slice(0, 120),
      icon_name: input.iconName ?? 'Layers',
      color_id: input.colorId ?? 'iris',
      source_mode: input.sourceMode ?? 'describe',
      schema_columns: input.schemaColumns ?? [],
      provenance_summary: input.provenanceSummary ?? 'Workspace record',
      sort_order: input.sortOrder ?? 0,
      created_by: userId,
    };
    const result = await db
      .from(WORKSPACES_TABLE)
      .insert(record)
      .select(WORKSPACE_COLUMNS)
      .limit(1);
    return mapCustomWorkspaceRow(firstRow(result, 'create workspace'));
  };

  const updateCustomWorkspace = async (
    workspaceId: string,
    workspaceScopeId: string,
    patch: UpdateCustomWorkspaceInput,
  ): Promise<StakeholderCustomWorkspace> => {
    const scope = requireScopeId(workspaceScopeId);
    const result = await getDb()
      .from(WORKSPACES_TABLE)
      .update(toWorkspacePatchRecord(patch))
      .eq('id', workspaceId)
      .eq('workspace_scope_id', scope)
      .select(WORKSPACE_COLUMNS)
      .limit(1);
    return mapCustomWorkspaceRow(firstRow(result, 'update workspace'));
  };

  /** Soft delete: the row and its store rows stay for audit, hidden from lists. */
  const archiveCustomWorkspace = async (workspaceId: string, workspaceScopeId: string) => {
    const scope = requireScopeId(workspaceScopeId);
    const result = await getDb()
      .from(WORKSPACES_TABLE)
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', workspaceId)
      .eq('workspace_scope_id', scope);
    asRows(result, 'archive workspace');
  };

  const listStoreRows = async (
    workspaceId: string,
    workspaceScopeId: string,
    limit = 500,
  ): Promise<StakeholderStoreRow[]> => {
    const scope = requireScopeId(workspaceScopeId);
    const effectiveLimit = Math.min(Math.max(1, Math.trunc(limit)), 5000);
    const result = await getDb()
      .from(STORE_ROWS_TABLE)
      .select(STORE_ROW_COLUMNS)
      .eq('workspace_id', workspaceId)
      .eq('workspace_scope_id', scope)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(effectiveLimit);
    return asRows(result, 'list store rows').map(mapStoreRow);
  };

  const insertStoreRow = async (input: InsertStoreRowInput): Promise<StakeholderStoreRow> => {
    const scope = requireScopeId(input.workspaceScopeId);
    const db = getDb();
    const userId = await requireUserId(db);
    const result = await db
      .from(STORE_ROWS_TABLE)
      .insert({
        workspace_id: input.workspaceId,
        workspace_scope_id: scope,
        row_data: input.rowData,
        source_origin: input.sourceOrigin ?? 'manual',
        provenance_ref: input.provenanceRef ?? null,
        created_by: userId,
      })
      .select(STORE_ROW_COLUMNS)
      .limit(1);
    return mapStoreRow(firstRow(result, 'insert store row'));
  };

  const archiveStoreRow = async (rowId: string, workspaceScopeId: string) => {
    const scope = requireScopeId(workspaceScopeId);
    const result = await getDb()
      .from(STORE_ROWS_TABLE)
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', rowId)
      .eq('workspace_scope_id', scope);
    asRows(result, 'archive store row');
  };

  /**
   * Bulk CSV import into a Store workspace. Every row carries
   * `source_origin = 'csv'` and a `provenance_ref` naming the file, the import
   * time, and the source line so each value can be cited back to its upload.
   */
  const importCsvStoreRows = async (params: {
    workspace: Pick<StakeholderCustomWorkspace, 'id' | 'workspaceScopeId'>;
    csvText: string;
    fileName: string;
    importedAt?: string;
  }): Promise<CsvStoreImportResult> => {
    const scope = requireScopeId(params.workspace.workspaceScopeId);
    const inference = inferCsvStore(params.csvText);
    const safeName = params.fileName.replace(/[^\w.\- ]+/g, '').slice(0, 120) || 'upload.csv';
    const provenanceTag = `csv:${safeName}@${params.importedAt ?? new Date().toISOString()}`;
    const result: CsvStoreImportResult = {
      insertedCount: 0,
      skippedRowCount: inference.skippedRowCount,
      truncated: inference.truncated,
      columns: inference.columns,
      provenanceTag,
    };
    if (inference.rows.length === 0) return result;
    const db = getDb();
    const userId = await requireUserId(db);
    for (let start = 0; start < inference.rows.length; start += CSV_IMPORT_CHUNK_SIZE) {
      const chunk = inference.rows.slice(start, start + CSV_IMPORT_CHUNK_SIZE).map((row, i) => ({
        workspace_id: params.workspace.id,
        workspace_scope_id: scope,
        row_data: row,
        source_origin: 'csv',
        provenance_ref: `${provenanceTag}#row-${start + i + 1}`,
        created_by: userId,
      }));
      asRows(await db.from(STORE_ROWS_TABLE).insert(chunk), 'import csv rows');
      result.insertedCount += chunk.length;
    }
    return result;
  };

  const listCardLayouts = async (
    workspaceScopeId: string | null | undefined,
    roomKey: string,
  ): Promise<StakeholderCardLayout[]> => {
    const scope = requireScopeId(workspaceScopeId);
    const result = await getDb()
      .from(CARD_LAYOUTS_TABLE)
      .select(CARD_LAYOUT_COLUMNS)
      .eq('workspace_scope_id', scope)
      .eq('room_key', roomKey)
      .is('deleted_at', null)
      .order('position_index', { ascending: true })
      .limit(200);
    return asRows(result, 'list card layouts').map(mapCardLayoutRow);
  };

  /** Upsert a room's card spans, order, and visibility for one scope. */
  const saveCardLayouts = async (
    workspaceScopeId: string | null | undefined,
    roomKey: string,
    layouts: readonly CardLayoutInput[],
  ): Promise<StakeholderCardLayout[]> => {
    const scope = requireScopeId(workspaceScopeId);
    if (!roomKey.trim()) throw new StakeholderWorkspaceError('invalid_input', 'Missing room.');
    if (layouts.length === 0) return [];
    const bad = layouts.find((l) => !isCardSizeSpan(l.sizeSpan) || !l.cardKey.trim());
    if (bad) {
      throw new StakeholderWorkspaceError('invalid_input', `Invalid card layout: ${bad.cardKey}`);
    }
    const db = getDb();
    const userId = await requireUserId(db);
    const records = layouts.map((l) => ({
      workspace_scope_id: scope,
      room_key: roomKey,
      card_key: l.cardKey,
      size_span: l.sizeSpan,
      position_index: Math.max(0, Math.trunc(l.positionIndex)),
      hidden: l.hidden ?? false,
      config: l.config ?? {},
      updated_by: userId,
    }));
    const result = await db
      .from(CARD_LAYOUTS_TABLE)
      .upsert(records, { onConflict: 'workspace_scope_id,room_key,card_key' })
      .select(CARD_LAYOUT_COLUMNS)
      .limit(records.length);
    return asRows(result, 'save card layouts').map(mapCardLayoutRow);
  };

  return {
    listCustomWorkspaces,
    createCustomWorkspace,
    updateCustomWorkspace,
    archiveCustomWorkspace,
    listStoreRows,
    insertStoreRow,
    archiveStoreRow,
    importCsvStoreRows,
    listCardLayouts,
    saveCardLayouts,
  };
}

export type StakeholderWorkspacesApi = ReturnType<typeof createStakeholderWorkspacesApi>;

export const stakeholderWorkspacesApi: StakeholderWorkspacesApi = createStakeholderWorkspacesApi(
  () => api.supabase as unknown as StakeholderWorkspacesDb,
);
