/**
 * Row mappers and guards for the stakeholder workspace tables.
 *
 * PostgREST rows arrive as `unknown`; each mapper validates the fields it
 * needs and throws `malformed_row` rather than letting a bad shape reach a
 * card. Kept apart from the API module so both stay under the size budget.
 */

import {
  STORE_ROW_ORIGINS,
  StakeholderWorkspaceError,
  WORKSPACE_SOURCE_MODES,
  isCardSizeSpan,
  isStoreColumnType,
  type StakeholderCardLayout,
  type StakeholderCustomWorkspace,
  type StakeholderStoreRow,
  type StoreCellValue,
  type StoreRowData,
  type StoreRowOrigin,
  type StoreSchemaColumn,
  type UpdateCustomWorkspaceInput,
  type WorkspaceSourceMode,
} from './types';

type Raw = Record<string, unknown>;

export const WORKSPACE_COLUMNS =
  'id, workspace_scope_id, scope_kind, slug, label, icon_name, color_id, source_mode, schema_columns, provenance_summary, sort_order, created_by, created_at, updated_at';
export const STORE_ROW_COLUMNS =
  'id, workspace_id, workspace_scope_id, row_data, source_origin, provenance_ref, created_by, created_at';
export const CARD_LAYOUT_COLUMNS =
  'id, workspace_scope_id, room_key, card_key, size_span, position_index, hidden, config, updated_by, updated_at';

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asRecord(value: unknown, table: string): Raw {
  if (!isRecord(value)) {
    throw new StakeholderWorkspaceError('malformed_row', `${table}: row is not an object`);
  }
  return value;
}

function str(row: Raw, key: string, table: string): string {
  const value = row[key];
  if (typeof value !== 'string') {
    throw new StakeholderWorkspaceError('malformed_row', `${table}: ${key} is not text`);
  }
  return value;
}

function optStr(row: Raw, key: string): string | null {
  const value = row[key];
  return typeof value === 'string' ? value : null;
}

function num(row: Raw, key: string, fallback: number): number {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Reject a missing or blank scope before any query is built. */
export function requireScopeId(scopeId: string | null | undefined): string {
  const trimmed = typeof scopeId === 'string' ? scopeId.trim() : '';
  if (!trimmed) {
    throw new StakeholderWorkspaceError('missing_scope', 'No workspace scope is active.');
  }
  return trimmed;
}

/** Lowercase kebab slug that satisfies the table's slug check. */
export function slugifyWorkspaceLabel(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/g, '');
  return slug || 'workspace';
}

export function parseSchemaColumns(value: unknown): StoreSchemaColumn[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): StoreSchemaColumn[] => {
    if (!isRecord(entry)) return [];
    const { key, label, type, options } = entry;
    if (typeof key !== 'string' || !isStoreColumnType(type)) return [];
    const column: StoreSchemaColumn = {
      key,
      label: typeof label === 'string' ? label : key,
      type,
    };
    if (Array.isArray(options)) {
      column.options = options.filter((o): o is string => typeof o === 'string');
    }
    return [column];
  });
}

function parseRowData(value: unknown): StoreRowData {
  if (!isRecord(value)) return {};
  const data: StoreRowData = {};
  for (const [key, cell] of Object.entries(value)) {
    const keep: StoreCellValue =
      typeof cell === 'string' || (typeof cell === 'number' && Number.isFinite(cell)) ? cell : null;
    data[key] = keep;
  }
  return data;
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function mapCustomWorkspaceRow(value: unknown): StakeholderCustomWorkspace {
  const t = 'stakeholder_custom_workspaces';
  const row = asRecord(value, t);
  const scopeKind = row.scope_kind === 'principal' ? 'principal' : 'nonprofit';
  return {
    id: str(row, 'id', t),
    workspaceScopeId: str(row, 'workspace_scope_id', t),
    scopeKind,
    slug: str(row, 'slug', t),
    label: str(row, 'label', t),
    iconName: optStr(row, 'icon_name') ?? 'Layers',
    colorId: optStr(row, 'color_id') ?? 'iris',
    sourceMode: oneOf<WorkspaceSourceMode>(WORKSPACE_SOURCE_MODES, row.source_mode, 'describe'),
    schemaColumns: parseSchemaColumns(row.schema_columns),
    provenanceSummary: optStr(row, 'provenance_summary') ?? 'Workspace record',
    sortOrder: num(row, 'sort_order', 0),
    createdBy: optStr(row, 'created_by'),
    createdAt: str(row, 'created_at', t),
    updatedAt: optStr(row, 'updated_at') ?? str(row, 'created_at', t),
  };
}

export function mapStoreRow(value: unknown): StakeholderStoreRow {
  const t = 'stakeholder_store_rows';
  const row = asRecord(value, t);
  return {
    id: str(row, 'id', t),
    workspaceId: str(row, 'workspace_id', t),
    workspaceScopeId: str(row, 'workspace_scope_id', t),
    rowData: parseRowData(row.row_data),
    sourceOrigin: oneOf<StoreRowOrigin>(STORE_ROW_ORIGINS, row.source_origin, 'manual'),
    provenanceRef: optStr(row, 'provenance_ref'),
    createdBy: optStr(row, 'created_by'),
    createdAt: str(row, 'created_at', t),
  };
}

export function mapCardLayoutRow(value: unknown): StakeholderCardLayout {
  const t = 'stakeholder_card_layouts';
  const row = asRecord(value, t);
  const span = row.size_span;
  return {
    id: optStr(row, 'id'),
    workspaceScopeId: str(row, 'workspace_scope_id', t),
    roomKey: str(row, 'room_key', t),
    cardKey: str(row, 'card_key', t),
    sizeSpan: isCardSizeSpan(span) ? span : '2x1',
    positionIndex: num(row, 'position_index', 0),
    hidden: row.hidden === true,
    config: isRecord(row.config) ? row.config : {},
    updatedAt: optStr(row, 'updated_at'),
  };
}

/** camelCase patch to the snake_case columns callers are allowed to change. */
export function toWorkspacePatchRecord(patch: UpdateCustomWorkspaceInput): Raw {
  const record: Raw = {};
  if (patch.label !== undefined) {
    const label = patch.label.trim();
    if (!label) throw new StakeholderWorkspaceError('invalid_input', 'A workspace needs a name.');
    record.label = label.slice(0, 120);
  }
  if (patch.iconName !== undefined) record.icon_name = patch.iconName;
  if (patch.colorId !== undefined) record.color_id = patch.colorId;
  if (patch.schemaColumns !== undefined) record.schema_columns = patch.schemaColumns;
  if (patch.provenanceSummary !== undefined) record.provenance_summary = patch.provenanceSummary;
  if (patch.sortOrder !== undefined) record.sort_order = patch.sortOrder;
  if (Object.keys(record).length === 0) {
    throw new StakeholderWorkspaceError('invalid_input', 'Nothing to update.');
  }
  return record;
}
