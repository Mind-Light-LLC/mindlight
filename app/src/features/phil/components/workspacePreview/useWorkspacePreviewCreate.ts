/**
 * The workspace preview's one read and two decisions (thread 8).
 *
 * - The approval row: the server bridged the staged `stage_workspace_create`
 *   into `phil_work_items` when Phil staged it; the card finds that row by the
 *   exact staged args, the same way the widget preview does.
 * - Create: `workspaceAgencyApi.approve`, the existing staged-action approval
 *   (`workspace-agency-approve`), with the reviewed preview as `editedDraft`.
 *   The server checks the approver, who may press Create and the org's
 *   `phil.workspace_preview` flag; the card creates nothing itself and shows
 *   the server's answer verbatim when it refuses.
 * - Not now: rejects the row. The card is set aside either way, and nothing was
 *   ever created, so there is nothing to undo.
 */
import { useCallback, useEffect, useState } from 'react';
import { intelligenceApi } from '@api';
import { workspaceAgencyApi, type WorkspacePageCommitted } from '@api/domains/workspaceAgency';
import { canonicalJson } from '../blocks/widgetPreview/widgetPreviewModel';
import { WORKSPACE_CREATE_TARGET } from './workspacePreviewModel';

/** How many recent Phil work items to search for the bridged row. */
const WORK_ITEM_SEARCH_LIMIT = 50;

export const WORKSPACE_PREVIEW_EVENT = 'mindlight:workspace-preview';
export const REFRESH_CUSTOM_WORKSPACES_EVENT = 'mindlight:refresh-custom-workspaces';
export const OPEN_WORKSPACE_PAGE_EVENT = 'mindlight:open-workspace-page';

const MISSING_NOTE =
  'This preview is not waiting for approval anymore. Ask Phil to show it again to create it.';
const CREATE_FAILED = 'The workspace could not be created right now. Try again in a moment.';

export type WorkspaceCreateState =
  | { phase: 'finding' }
  | { phase: 'ready'; workItemId: string }
  | { phase: 'creating'; workItemId: string }
  | { phase: 'created'; committed: WorkspacePageCommitted }
  | { phase: 'refused'; workItemId: string; note: string }
  | { phase: 'dismissing'; workItemId: string | null }
  | { phase: 'dismissed' }
  | { phase: 'closed'; note: string }
  | { phase: 'missing'; note: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** The newest bridged row whose staged args are byte-equal once keys are sorted. */
export function matchStagedWorkspaceRow(
  rows: unknown,
  args: Record<string, unknown>,
): { id: string; status: string } | null {
  if (!Array.isArray(rows)) return null;
  const want = canonicalJson(args);
  for (const row of rows) {
    if (!isRecord(row) || str(row.capability_key) !== WORKSPACE_CREATE_TARGET) continue;
    const draft = isRecord(row.draft_action) ? row.draft_action : null;
    const action = draft && isRecord(draft.taskAction) ? draft.taskAction : null;
    if (!action || canonicalJson(action.args) !== want) continue;
    const id = str(row.id);
    if (id) return { id, status: str(row.status) };
  }
  return null;
}

export function stateForRow(row: { id: string; status: string } | null): WorkspaceCreateState {
  if (!row) return { phase: 'missing', note: MISSING_NOTE };
  if (row.status === 'pending_approval') return { phase: 'ready', workItemId: row.id };
  if (row.status === 'executed') {
    return {
      phase: 'closed',
      note: 'This workspace was already created. Look for it in your rail.',
    };
  }
  if (row.status === 'rejected') {
    return { phase: 'closed', note: 'This preview was set aside. Nothing was created.' };
  }
  return { phase: 'closed', note: 'This preview was already decided.' };
}

function dispatch(name: string, detail?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, detail ? { detail } : undefined));
}

/** Tells the rail where the new page will go while the preview is open (T32 reads it). */
export function useWorkspacePreviewBeacon(
  cardId: string,
  name: string,
  colorId: string,
  open: boolean,
): void {
  useEffect(() => {
    if (!open) return undefined;
    dispatch(WORKSPACE_PREVIEW_EVENT, { open: true, cardId, name, colorId });
    return () => dispatch(WORKSPACE_PREVIEW_EVENT, { open: false, cardId });
  }, [cardId, name, colorId, open]);
}

/** Asks the rail to pick up the new page and open it. */
export function announceCreatedPage(committed: WorkspacePageCommitted, open: boolean): void {
  dispatch(REFRESH_CUSTOM_WORKSPACES_EVENT);
  if (open) {
    dispatch(OPEN_WORKSPACE_PAGE_EVENT, {
      pageId: committed.pageId,
      title: committed.title,
      tab: committed.workspaceTab,
    });
  }
}

export interface WorkspaceCreateControl {
  state: WorkspaceCreateState;
  create: (editedDraft: Record<string, unknown>, note: string) => Promise<void>;
  dismiss: () => Promise<void>;
}

export function useWorkspacePreviewCreate(
  nonprofitId: string,
  args: Record<string, unknown>,
): WorkspaceCreateControl {
  const [state, setState] = useState<WorkspaceCreateState>({ phase: 'finding' });

  useEffect(() => {
    let alive = true;
    setState({ phase: 'finding' });
    intelligenceApi
      .listWorkItems(nonprofitId, { assistantKey: 'phil', limit: WORK_ITEM_SEARCH_LIMIT })
      .then((res) => {
        if (alive)
          setState(stateForRow(res.error ? null : matchStagedWorkspaceRow(res.data, args)));
      })
      .catch(() => {
        if (alive) setState(stateForRow(null));
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId, args]);

  const create = useCallback(
    async (editedDraft: Record<string, unknown>, note: string) => {
      if (state.phase !== 'ready' && state.phase !== 'refused') return;
      const workItemId = state.workItemId;
      setState({ phase: 'creating', workItemId });
      const out = await workspaceAgencyApi.approve({
        nonprofitId,
        workItemId,
        editedDraft,
        resolutionNote: note,
      });
      if (out.ok && out.status === 'executed') {
        announceCreatedPage(out.committed, false);
        setState({ phase: 'created', committed: out.committed });
        return;
      }
      const message = 'message' in out && out.message ? out.message : CREATE_FAILED;
      setState({ phase: 'refused', workItemId, note: message });
    },
    [state, nonprofitId],
  );

  const dismiss = useCallback(async () => {
    const workItemId =
      state.phase === 'ready' || state.phase === 'refused' ? state.workItemId : null;
    setState({ phase: 'dismissing', workItemId });
    if (workItemId) {
      // Set aside either way: a refused rejection leaves the row in approvals, and nothing exists.
      await workspaceAgencyApi.reject({ nonprofitId, workItemId, resolutionNote: 'Not now' });
    }
    setState({ phase: 'dismissed' });
  }, [state, nonprofitId]);

  return { state, create, dismiss };
}
