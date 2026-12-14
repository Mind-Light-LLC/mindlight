import { isWorkspacePageTab, isWorkspaceRailGroup } from './widgetTypes';
import type { WorkspacePage } from './widgetTypes';

type Row = Record<string, unknown>;

export const PAGE_COLUMNS =
  'id, nonprofit_id, workspace_tab, title, position, pinned, created_by, archived_at, created_at, updated_at';

export const PAGE_STYLE_COLUMNS = `${PAGE_COLUMNS}, icon_id, color_id, rail_group`;

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function optionalStringOrNull(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string';
}

export function toWorkspacePage(value: unknown): WorkspacePage | null {
  if (!isRow(value)) return null;
  const row = value;
  if (
    typeof row.id !== 'string' ||
    typeof row.nonprofit_id !== 'string' ||
    !isWorkspacePageTab(row.workspace_tab) ||
    typeof row.title !== 'string' ||
    row.title.trim().length === 0 ||
    typeof row.position !== 'number' ||
    !Number.isInteger(row.position) ||
    row.position < 0 ||
    row.position > 999 ||
    typeof row.pinned !== 'boolean' ||
    !stringOrNull(row.created_by) ||
    !stringOrNull(row.archived_at) ||
    !optionalStringOrNull(row.icon_id) ||
    !optionalStringOrNull(row.color_id) ||
    (row.rail_group !== undefined && !isWorkspaceRailGroup(row.rail_group)) ||
    typeof row.created_at !== 'string' ||
    typeof row.updated_at !== 'string'
  ) {
    return null;
  }
  const base: WorkspacePage = {
    id: row.id,
    nonprofitId: row.nonprofit_id,
    tab: row.workspace_tab,
    title: row.title,
    position: row.position,
    pinned: row.pinned,
    createdBy: row.created_by,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.icon_id !== undefined) base.iconId = row.icon_id?.trim() || null;
  if (row.color_id !== undefined) base.colorId = row.color_id?.trim() || null;
  if (isWorkspaceRailGroup(row.rail_group)) base.railGroup = row.rail_group;
  return base;
}
