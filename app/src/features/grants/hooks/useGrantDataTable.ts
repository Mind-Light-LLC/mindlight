/**
 * useGrantDataTable — React Query read/write hook for one section's data table.
 *
 * Reads the single `grant_data_tables` row for a section through @api (never
 * supabase directly) and exposes mutators that compute the next column/row
 * shape and persist it via an idempotent upsert (conflict on section_id). The
 * working table is held in local state so edits feel instant; every mutator
 * also flushes to the DB and busts the query cache.
 *
 * BrandedGrid is presentational; ALL DB I/O for the grid lives here.
 */

import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { grantDataTablesApi } from '@api';
import type {
  ColumnSchema,
  ColumnType,
  RowData,
  CellValue,
  GrantDataTable,
} from '../components/BrandedGrid/brandedGridTypes';
import { templateColumns } from '../constants/dataTableTemplates';

export interface UseGrantDataTableArgs {
  sectionId: string;
  applicationId: string;
  nonprofitId: string;
}

export interface UseGrantDataTableResult {
  table: GrantDataTable | null;
  columns: ColumnSchema[];
  rows: RowData[];
  loading: boolean;
  saving: boolean;
  error: string | null;
  addColumn: (label: string, type: ColumnType) => Promise<void>;
  renameColumn: (key: string, label: string) => Promise<void>;
  addRow: () => Promise<void>;
  deleteRow: (index: number) => Promise<void>;
  moveRow: (index: number, direction: -1 | 1) => Promise<void>;
  setCellValue: (rowIndex: number, columnKey: string, raw: string) => Promise<void>;
  applyTemplate: (templateKey: string) => Promise<void>;
}

export const dataTableQueryKey = (sectionId: string) =>
  ['grants', 'data-table', sectionId] as const;

/** Build an empty row keyed for every column. */
function emptyRow(columns: ColumnSchema[]): RowData {
  const row: RowData = {};
  for (const col of columns) row[col.key] = { raw: '' };
  return row;
}

/** Slugify a label into a stable, unique-enough column key. */
function columnKeyFromLabel(label: string, existing: ColumnSchema[]): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'col';
  let key = base;
  let n = 1;
  const taken = new Set(existing.map((c) => c.key));
  while (taken.has(key)) key = `${base}_${n++}`;
  return key;
}

function toLocalTable(
  row: Awaited<ReturnType<typeof grantDataTablesApi.get>>['data'],
): GrantDataTable | null {
  if (!row) return null;
  return {
    id: row.id,
    section_id: row.section_id,
    columns: Array.isArray(row.columns) ? row.columns : [],
    rows: Array.isArray(row.rows) ? row.rows : [],
    template_key: row.template_key ?? null,
    updated_by: row.updated_by ?? null,
  };
}

export function useGrantDataTable({
  sectionId,
  applicationId,
  nonprofitId,
}: UseGrantDataTableArgs): UseGrantDataTableResult {
  const queryClient = useQueryClient();
  const enabled = Boolean(sectionId);
  const [local, setLocal] = useState<GrantDataTable | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: dataTableQueryKey(sectionId),
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<GrantDataTable | null> => {
      const { data, error } = await grantDataTablesApi.get(sectionId);
      if (error) throw new Error(error.message ?? 'Failed to load data table');
      return toLocalTable(data);
    },
  });

  // Sync server state into the local working copy when it loads or changes.
  useEffect(() => {
    if (query.data !== undefined) setLocal(query.data);
  }, [query.data]);

  const columns = local?.columns ?? [];
  const rows = local?.rows ?? [];

  const persist = useCallback(
    async (next: GrantDataTable) => {
      setLocal(next);
      setSaving(true);
      setSaveError(null);
      const { data, error } = await grantDataTablesApi.upsert({
        section_id: sectionId,
        application_id: applicationId,
        nonprofit_id: nonprofitId,
        columns: next.columns,
        rows: next.rows,
        template_key: next.template_key,
      });
      setSaving(false);
      if (error) {
        setSaveError(error.message);
        return;
      }
      const saved = toLocalTable(data);
      if (saved) setLocal(saved);
      void queryClient.invalidateQueries({ queryKey: dataTableQueryKey(sectionId) });
    },
    [sectionId, applicationId, nonprofitId, queryClient],
  );

  /** Current working table, defaulting to an empty (not-yet-saved) shell. */
  const base = useCallback(
    (): GrantDataTable =>
      local ?? {
        id: '',
        section_id: sectionId,
        columns: [],
        rows: [],
        template_key: null,
        updated_by: null,
      },
    [local, sectionId],
  );

  const addColumn = useCallback(
    async (label: string, type: ColumnType) => {
      const cur = base();
      const key = columnKeyFromLabel(label, cur.columns);
      const nextColumns = [...cur.columns, { key, label, type }];
      const nextRows = cur.rows.map((r) => ({ ...r, [key]: { raw: '' } as CellValue }));
      await persist({ ...cur, columns: nextColumns, rows: nextRows });
    },
    [base, persist],
  );

  const renameColumn = useCallback(
    async (key: string, label: string) => {
      const cur = base();
      const nextColumns = cur.columns.map((c) => (c.key === key ? { ...c, label } : c));
      await persist({ ...cur, columns: nextColumns });
    },
    [base, persist],
  );

  const addRow = useCallback(async () => {
    const cur = base();
    await persist({ ...cur, rows: [...cur.rows, emptyRow(cur.columns)] });
  }, [base, persist]);

  const deleteRow = useCallback(
    async (index: number) => {
      const cur = base();
      if (index < 0 || index >= cur.rows.length) return;
      const nextRows = cur.rows.filter((_, i) => i !== index);
      await persist({ ...cur, rows: nextRows });
    },
    [base, persist],
  );

  const moveRow = useCallback(
    async (index: number, direction: -1 | 1) => {
      const cur = base();
      const target = index + direction;
      if (index < 0 || index >= cur.rows.length || target < 0 || target >= cur.rows.length) return;
      const nextRows = [...cur.rows];
      const [moved] = nextRows.splice(index, 1);
      nextRows.splice(target, 0, moved);
      await persist({ ...cur, rows: nextRows });
    },
    [base, persist],
  );

  const setCellValue = useCallback(
    async (rowIndex: number, columnKey: string, raw: string) => {
      const cur = base();
      if (rowIndex < 0 || rowIndex >= cur.rows.length) return;
      const nextRows = cur.rows.map((r, i) =>
        i === rowIndex ? { ...r, [columnKey]: { raw } } : r,
      );
      await persist({ ...cur, rows: nextRows });
    },
    [base, persist],
  );

  const applyTemplate = useCallback(
    async (templateKey: string) => {
      const cols = templateColumns(templateKey);
      if (!cols) return;
      const cur = base();
      await persist({
        ...cur,
        columns: cols,
        rows: [emptyRow(cols)],
        template_key: templateKey,
      });
    },
    [base, persist],
  );

  return {
    table: local,
    columns,
    rows,
    loading: query.isLoading,
    saving,
    error: (query.error as Error | null)?.message ?? saveError,
    addColumn,
    renameColumn,
    addRow,
    deleteRow,
    moveRow,
    setCellValue,
    applyTemplate,
  };
}
