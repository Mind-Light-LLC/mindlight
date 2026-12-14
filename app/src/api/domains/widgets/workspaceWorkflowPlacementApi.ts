import { TaskBankError } from '../taskBank';
import type { TaskBankResult } from '../taskBank';
import { currentUserId, db, dbFailure, invalid, shapeFailure, signedOut } from './widgetDb';
import { fail } from './widgetPlacement';
import { isWorkspaceCardKey } from './workspaceCardCatalog';
import type { WorkspaceCardKey, WorkspaceCardTab } from './workspaceCardCatalog';
import {
  CARD_SPAN_RULE,
  PLACEMENT_POSITION_MAX,
  isCardSize,
  toPlacement,
  toPlacements,
  validScope,
} from './workspaceWorkflowPlacementRows';
import type {
  WorkspaceCardSpan,
  WorkspaceWorkflowPlacement,
} from './workspaceWorkflowPlacementRows';

type Result<T> = Promise<TaskBankResult<T>>;
const COLUMNS =
  'id, nonprofit_id, workspace_tab, page_id, workflow_key, position, pinned, col_span, row_span, created_by, deleted_at, created_at, updated_at';
const LIST_CAP = 200;

/** One card of a new layout, ready to store. */
export interface NewPlacement extends WorkspaceCardSpan {
  key: WorkspaceCardKey;
  position: number;
}

function scopeQuery(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  limit: number,
  key?: WorkspaceCardKey,
  withRemoved = false,
) {
  let query = db()
    .from('workspace_workflow_placements')
    .select(COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('workspace_tab', tab);
  query = pageId === null ? query.is('page_id', null) : query.eq('page_id', pageId);
  if (key) query = query.eq('workflow_key', key);
  if (!withRemoved) query = query.is('deleted_at', null);
  return query.limit(limit);
}

/** A page's rows for the layout read: live rows first, then removed ones, newest removal first. */
export function selectPageRows(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  limit: number,
) {
  return scopeQuery(nonprofitId, tab, pageId, limit, undefined, true).order('deleted_at', {
    ascending: false,
    nullsFirst: true,
  });
}

/** Add several cards in one statement, so a page's first layout lands whole or not at all. */
export function insertPlacementRows(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  userId: string,
  cards: readonly NewPlacement[],
) {
  const rows = cards.map((card) => ({
    nonprofit_id: nonprofitId,
    workspace_tab: tab,
    page_id: pageId,
    workflow_key: card.key,
    position: card.position,
    col_span: card.colSpan,
    row_span: card.rowSpan,
    created_by: userId,
  }));
  return db().from('workspace_workflow_placements').insert(rows).select(COLUMNS).limit(rows.length);
}

async function list(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
): Result<WorkspaceWorkflowPlacement[]> {
  if (!validScope(nonprofitId, tab, pageId))
    return fail(invalid('A nonprofit, workspace and page are required.'));
  if (!(await currentUserId())) return fail(signedOut('see workflow widgets'));
  const res = await scopeQuery(nonprofitId, tab, pageId, LIST_CAP + 1)
    .order('pinned', { ascending: false })
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (res.error) return fail(dbFailure(res.error, 'Workflow widgets could not be read.'));
  const placements = toPlacements(res.data, nonprofitId, tab, pageId);
  if (!placements || placements.some((item) => item.deletedAt !== null)) {
    return fail(shapeFailure('workflow widget list'));
  }
  if (placements.length > LIST_CAP)
    return fail(invalid('This page has too many workflow widgets to display.'));
  return { data: placements, error: null };
}

async function findLive(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  key: WorkspaceCardKey,
): Result<WorkspaceWorkflowPlacement | null> {
  const res = await scopeQuery(nonprofitId, tab, pageId, 2, key);
  if (res.error) return fail(dbFailure(res.error, 'The workflow widget could not be read.'));
  const rows = toPlacements(res.data, nonprofitId, tab, pageId);
  if (!rows || rows.length > 1 || rows.some((row) => row.key !== key || row.deletedAt !== null)) {
    return fail(shapeFailure('workflow widget'));
  }
  return { data: rows[0] ?? null, error: null };
}

// Adds a card to an arranged page. On an unarranged page this one row would become the
// whole layout, so that case goes through workspaceCardLayoutApi.arrange.
async function keep(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  key: string,
): Result<WorkspaceWorkflowPlacement> {
  if (!validScope(nonprofitId, tab, pageId) || !isWorkspaceCardKey(tab, key)) {
    return fail(invalid('A nonprofit, page and known workspace workflow are required.'));
  }
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('keep a workflow widget'));
  const existing = await findLive(nonprofitId, tab, pageId, key);
  if (existing.error) return fail(existing.error);
  if (existing.data) return { data: existing.data, error: null };
  const res = await db()
    .from('workspace_workflow_placements')
    .insert({
      nonprofit_id: nonprofitId,
      workspace_tab: tab,
      page_id: pageId,
      workflow_key: key,
      created_by: userId,
    })
    .select(COLUMNS)
    .single();
  if (res.error?.code === '23505') {
    const winner = await findLive(nonprofitId, tab, pageId, key);
    return winner.data
      ? { data: winner.data, error: null }
      : fail(winner.error ?? dbFailure(res.error, 'The workflow widget could not be kept.'));
  }
  if (res.error) return fail(dbFailure(res.error, 'The workflow widget could not be kept.'));
  const placement = toPlacement(res.data, nonprofitId, tab, pageId);
  return placement && placement.key === key
    ? { data: placement, error: null }
    : fail(shapeFailure('new workflow widget'));
}

async function update(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  placementId: string,
  patch: Record<string, unknown>,
  action: string,
): Result<WorkspaceWorkflowPlacement> {
  if (!validScope(nonprofitId, tab, pageId) || !placementId) {
    return fail(invalid('A nonprofit, workspace, page and placement are required.'));
  }
  if (!(await currentUserId())) return fail(signedOut(action));
  let query = db()
    .from('workspace_workflow_placements')
    .update(patch)
    .eq('id', placementId)
    .eq('nonprofit_id', nonprofitId)
    .eq('workspace_tab', tab)
    .is('deleted_at', null);
  query = pageId === null ? query.is('page_id', null) : query.eq('page_id', pageId);
  const res = await query.select(COLUMNS).maybeSingle();
  if (res.error) return fail(dbFailure(res.error, 'The workflow widget could not be changed.'));
  if (res.data === null) {
    return fail(
      new TaskBankError(
        'The workflow widget is unavailable or this team seat cannot change it.',
        'forbidden',
      ),
    );
  }
  const placement = toPlacement(res.data, nonprofitId, tab, pageId);
  return placement
    ? { data: placement, error: null }
    : fail(shapeFailure('updated workflow widget'));
}

function remove(nonprofitId: string, tab: WorkspaceCardTab, pageId: string | null, id: string) {
  return update(
    nonprofitId,
    tab,
    pageId,
    id,
    { deleted_at: new Date().toISOString() },
    'remove the workflow widget',
  );
}

function pin(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  id: string,
  pinned: boolean,
) {
  return typeof pinned === 'boolean'
    ? update(nonprofitId, tab, pageId, id, { pinned }, 'pin the workflow widget')
    : Promise.resolve(fail<WorkspaceWorkflowPlacement>(invalid('Pinned must be true or false.')));
}

function move(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  id: string,
  position: number,
) {
  return Number.isInteger(position) && position >= 0 && position <= PLACEMENT_POSITION_MAX
    ? update(nonprofitId, tab, pageId, id, { position }, 'move the workflow widget')
    : Promise.resolve(
        fail<WorkspaceWorkflowPlacement>(
          invalid(`Position must be a whole number 0 to ${PLACEMENT_POSITION_MAX}.`),
        ),
      );
}

/** Save a card's size in grid cells. A null span puts that side back to the card's default. */
function resize(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
  id: string,
  size: WorkspaceCardSpan,
) {
  const patch = { col_span: size?.colSpan, row_span: size?.rowSpan };
  return isCardSize(patch.col_span, patch.row_span)
    ? update(nonprofitId, tab, pageId, id, patch, 'resize the card')
    : Promise.resolve(fail<WorkspaceWorkflowPlacement>(invalid(CARD_SPAN_RULE)));
}

export const workspaceWorkflowPlacementApi = { list, keep, remove, pin, move, resize };
