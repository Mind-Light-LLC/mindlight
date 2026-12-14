import { isWorkspaceCardKey, isWorkspaceCardTab } from './workspaceCardCatalog';
import type { WorkspaceCardKey, WorkspaceCardTab } from './workspaceCardCatalog';

/**
 * Shape guards and rules for rows of workspace_workflow_placements. The bounds
 * below mirror the table's own checks, so a value the database would refuse is
 * turned away before it is sent.
 */

/** Positions run 0 to 999. */
export const PLACEMENT_POSITION_MAX = 999;
/** The grid is four columns wide, and a card is at most three rows tall. */
export const COL_SPAN_MAX = 4;
export const ROW_SPAN_MAX = 3;
export const CARD_SPAN_RULE = `A card is 1 to ${COL_SPAN_MAX} columns wide and 1 to ${ROW_SPAN_MAX} rows tall.`;

/** A card's saved size in grid cells. Null means the card's default size, which lives in code. */
export interface WorkspaceCardSpan {
  colSpan: number | null;
  rowSpan: number | null;
}

export interface WorkspaceWorkflowPlacement extends WorkspaceCardSpan {
  id: string;
  nonprofitId: string;
  tab: WorkspaceCardTab;
  /** Null is the tab's own page. Home has no other. */
  pageId: string | null;
  key: WorkspaceCardKey;
  position: number;
  pinned: boolean;
  createdBy: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A row as stored, before its key is checked against the catalog. */
type StoredPlacement = Omit<WorkspaceWorkflowPlacement, 'key'> & { key: string };
type Row = Record<string, unknown>;

/** A whole number of cells from 1 to `max`, or null for the card's default size. */
function isCardSpan(value: unknown, max: number): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max)
  );
}

/** True when both sides of a size fit the grid. `CARD_SPAN_RULE` says so in words. */
export function isCardSize(colSpan: unknown, rowSpan: unknown): boolean {
  return isCardSpan(colSpan, COL_SPAN_MAX) && isCardSpan(rowSpan, ROW_SPAN_MAX);
}

export function validScope(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
): boolean {
  if (typeof nonprofitId !== 'string' || !nonprofitId.trim() || !isWorkspaceCardTab(tab)) {
    return false;
  }
  if (pageId === null) return true;
  // Home has no saved pages: workspace_pages does not admit the tab.
  return tab !== 'home' && typeof pageId === 'string' && pageId.trim().length > 0;
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function toStored(value: unknown): StoredPlacement | null {
  if (!isRow(value) || !isWorkspaceCardTab(value.workspace_tab)) return null;
  if (
    typeof value.id !== 'string' ||
    typeof value.nonprofit_id !== 'string' ||
    !nullableString(value.page_id) ||
    typeof value.workflow_key !== 'string' ||
    typeof value.position !== 'number' ||
    !Number.isInteger(value.position) ||
    value.position < 0 ||
    value.position > PLACEMENT_POSITION_MAX ||
    typeof value.pinned !== 'boolean' ||
    !isCardSpan(value.col_span, COL_SPAN_MAX) ||
    !isCardSpan(value.row_span, ROW_SPAN_MAX) ||
    !nullableString(value.created_by) ||
    !nullableString(value.deleted_at) ||
    typeof value.created_at !== 'string' ||
    typeof value.updated_at !== 'string'
  )
    return null;
  return {
    id: value.id,
    nonprofitId: value.nonprofit_id,
    tab: value.workspace_tab,
    pageId: value.page_id,
    key: value.workflow_key,
    position: value.position,
    pinned: value.pinned,
    colSpan: value.col_span,
    rowSpan: value.row_span,
    createdBy: value.created_by,
    deletedAt: value.deleted_at,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
  };
}

function isKnownCard(row: StoredPlacement): row is WorkspaceWorkflowPlacement {
  return isWorkspaceCardKey(row.tab, row.key);
}

/**
 * The rows of one page. Null when any row is malformed or belongs to another
 * nonprofit, tab or page: that is never read as an empty page. A row whose key
 * the catalog does not know is left out, because a newer build may have saved
 * a card this build has never heard of.
 */
export function toPlacements(
  data: unknown,
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
): WorkspaceWorkflowPlacement[] | null {
  if (!Array.isArray(data)) return null;
  const placements: WorkspaceWorkflowPlacement[] = [];
  for (const raw of data) {
    const row = toStored(raw);
    if (!row || row.nonprofitId !== nonprofitId || row.tab !== tab || row.pageId !== pageId) {
      return null;
    }
    if (isKnownCard(row)) placements.push(row);
  }
  return placements;
}

/** The one row a write returned. Null when it is malformed, out of scope or not a known card. */
export function toPlacement(
  value: unknown,
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
): WorkspaceWorkflowPlacement | null {
  return toPlacements([value], nonprofitId, tab, pageId)?.[0] ?? null;
}

/** Saved order: pinned cards first, then by position, the older row first on a tie. */
export function sortPlacements(
  rows: readonly WorkspaceWorkflowPlacement[],
): WorkspaceWorkflowPlacement[] {
  return [...rows].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      a.position - b.position ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}
