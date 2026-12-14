import type { TaskBankResult } from '../taskBank';
import { currentUserId, dbFailure, invalid, shapeFailure, signedOut } from './widgetDb';
import { fail } from './widgetPlacement';
import { isWorkspaceCardKey } from './workspaceCardCatalog';
import type { WorkspaceCardKey, WorkspaceCardTab } from './workspaceCardCatalog';
import { insertPlacementRows, selectPageRows } from './workspaceWorkflowPlacementApi';
import type { NewPlacement } from './workspaceWorkflowPlacementApi';
import {
  CARD_SPAN_RULE,
  isCardSize,
  sortPlacements,
  toPlacements,
  validScope,
} from './workspaceWorkflowPlacementRows';
import type { WorkspaceWorkflowPlacement } from './workspaceWorkflowPlacementRows';

/**
 * A whole page's card layout, shared by everyone in the organization.
 *
 * Until someone arranges a page it has no rows and shows its default layout
 * from code. The first arrange writes a row for every card on the page. After
 * that, cards change one at a time through workspaceWorkflowPlacementApi, and
 * a removed card keeps a soft-deleted row, so the page knows it was taken off
 * on purpose.
 */

type Result<T> = Promise<TaskBankResult<T>>;

/** Rows read per page. Only removed rows can pass it: a page has one live row per card. */
export const LAYOUT_ROW_CAP = 500;

export interface WorkspaceCardLayout {
  /** False until someone arranges the page. */
  arranged: boolean;
  /** The cards on the page, in saved order. */
  placements: WorkspaceWorkflowPlacement[];
  /** Cards someone removed and has not put back: each one's latest row, so its size is kept. */
  removed: WorkspaceWorkflowPlacement[];
  /** True when more rows exist than one read returns: the oldest removals may be missing. */
  removedCapped: boolean;
}

/** What `arrange` reports: the layout as saved, and whether this call is what saved it. */
export interface ArrangedCardLayout extends WorkspaceCardLayout {
  /** False when the page was already arranged. Nothing was written. */
  written: boolean;
}

/** One card of a page's first layout. Order in the list is order on the page. */
export interface WorkspaceCardDraft {
  key: string;
  /** Left out or null means the card's default size. */
  colSpan?: number | null;
  rowSpan?: number | null;
}

async function read(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
): Result<WorkspaceCardLayout> {
  const res = await selectPageRows(nonprofitId, tab, pageId, LAYOUT_ROW_CAP + 1);
  if (res.error) return fail(dbFailure(res.error, 'The page layout could not be read.'));
  const rows = toPlacements(res.data, nonprofitId, tab, pageId);
  if (!rows) return fail(shapeFailure('page layout'));
  const placements = sortPlacements(rows.filter((row) => row.deletedAt === null));
  const live = new Set(placements.map((row) => row.key));
  // The database allows one live row per card. Two would be a broken read, not a layout.
  if (live.size !== placements.length) return fail(shapeFailure('page layout'));
  const removed = new Map<WorkspaceCardKey, WorkspaceWorkflowPlacement>();
  for (const row of rows) {
    const kept = removed.get(row.key);
    const newer = !kept || (row.deletedAt ?? '') > (kept.deletedAt ?? '');
    if (row.deletedAt !== null && !live.has(row.key) && newer) removed.set(row.key, row);
  }
  return {
    data: {
      // Cards this build cannot name are left out here too, as the grid model does:
      // a page that holds only those shows its default layout.
      arranged: rows.length > 0,
      placements,
      removed: [...removed.values()],
      removedCapped: Array.isArray(res.data) && res.data.length > LAYOUT_ROW_CAP,
    },
    error: null,
  };
}

/** The saved layout of one page: its cards in order, and the ones someone removed. */
async function load(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
): Result<WorkspaceCardLayout> {
  if (!validScope(nonprofitId, tab, pageId)) {
    return fail(invalid('A nonprofit, workspace and page are required.'));
  }
  if (!(await currentUserId())) return fail(signedOut('see this page'));
  return read(nonprofitId, tab, pageId);
}

/** The cards ready to store, or the reason they cannot be. */
function checkDrafts(
  tab: WorkspaceCardTab,
  cards: readonly WorkspaceCardDraft[],
): NewPlacement[] | string {
  const drafts: readonly WorkspaceCardDraft[] = Array.isArray(cards) ? cards : [];
  if (drafts.length === 0) return 'A page layout needs at least one card.';
  const rows: NewPlacement[] = [];
  for (const draft of drafts) {
    const key = draft?.key;
    if (!isWorkspaceCardKey(tab, key)) return 'Every card must be one this page can hold.';
    if (rows.some((row) => row.key === key)) return 'A card can be on a page only once.';
    const colSpan = draft.colSpan ?? null;
    const rowSpan = draft.rowSpan ?? null;
    if (!isCardSize(colSpan, rowSpan)) return CARD_SPAN_RULE;
    rows.push({ key, position: rows.length, colSpan, rowSpan });
  }
  return rows;
}

/**
 * Save a page's first layout: one row per card, in the order given.
 *
 * A page is arranged once. If it already has rows, or a teammate arranges it in
 * the same moment, nothing is written and the saved layout comes back with
 * `written: false`, so the caller shows what is true and not what it sent.
 */
async function arrange(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  cards: readonly WorkspaceCardDraft[],
): Result<ArrangedCardLayout> {
  if (!validScope(nonprofitId, tab, pageId)) {
    return fail(invalid('A nonprofit, workspace and page are required.'));
  }
  const drafts = checkDrafts(tab, cards);
  if (typeof drafts === 'string') return fail(invalid(drafts));
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('arrange this page'));
  const saved = await read(nonprofitId, tab, pageId);
  if (!saved.data) return fail(saved.error ?? shapeFailure('page layout'));
  if (saved.data.arranged) return { data: { ...saved.data, written: false }, error: null };

  const res = await insertPlacementRows(nonprofitId, tab, pageId, userId, drafts);
  if (res.error?.code === '23505') {
    // A teammate arranged the page between the read and the write. Theirs stands.
    const winner = await read(nonprofitId, tab, pageId);
    return winner.data?.arranged
      ? { data: { ...winner.data, written: false }, error: null }
      : fail(winner.error ?? dbFailure(res.error, 'The page layout could not be saved.'));
  }
  if (res.error) return fail(dbFailure(res.error, 'The page layout could not be saved.'));
  const placements = sortPlacements(toPlacements(res.data, nonprofitId, tab, pageId) ?? []);
  const asSent =
    placements.length === drafts.length &&
    placements.every((row, index) => row.key === drafts[index].key && row.deletedAt === null);
  return asSent
    ? {
        data: { arranged: true, placements, removed: [], removedCapped: false, written: true },
        error: null,
      }
    : fail(shapeFailure('saved page layout'));
}

export const workspaceCardLayoutApi = { load, arrange };
