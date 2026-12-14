/**
 * The widget preview's two reads and its one action.
 *
 * - Live numbers: the same loader an installed view card uses
 *   (`loadCustomViewSnapshot`, which reads through `@api`). A failed read comes
 *   back empty, and the block then says it can't show the numbers yet instead
 *   of drawing a zero it does not have.
 * - The approval row: the server bridged the staged draft into
 *   `phil_work_items` when Phil staged it; the preview finds that row by its
 *   exact staged args.
 * - Add: `assistantActions.executeWorkItem`, the existing staged-widget
 *   approval (T17). The server checks the approver, the org's
 *   `phil.widget_create` flag and the provenance; the preview installs nothing
 *   itself and shows the server's answer verbatim when it refuses.
 */
import { useCallback, useEffect, useState } from 'react';
import { assistantActions, intelligenceApi } from '@api';
import { loadCustomViewSnapshot, type V8ViewCardProps } from '@features/widgets';
import {
  addStateForRow,
  matchStagedWidgetRow,
  type WidgetAddState,
  type WidgetPreviewDraft,
} from './widgetPreviewModel';

export type WidgetSnapshot = NonNullable<V8ViewCardProps['snapshot']>;

export type WidgetNumbersState =
  { status: 'loading' } | { status: 'ready'; snapshot: WidgetSnapshot } | { status: 'unavailable' };

/** How many recent Phil work items to search for the bridged row. */
const WORK_ITEM_SEARCH_LIMIT = 50;

const ADD_FAILED = 'The card could not be added right now. Try again in a moment.';

export function useWidgetNumbers(
  nonprofitId: string,
  draft: WidgetPreviewDraft,
): WidgetNumbersState {
  const dataset = draft.view?.dataset ?? null;
  const [state, setState] = useState<WidgetNumbersState>(
    dataset ? { status: 'loading' } : { status: 'unavailable' },
  );
  useEffect(() => {
    if (!dataset) {
      setState({ status: 'unavailable' });
      return undefined;
    }
    let alive = true;
    setState({ status: 'loading' });
    loadCustomViewSnapshot(nonprofitId, dataset)
      .then((snapshot) => {
        if (!alive) return;
        // The loader answers `{}` when the read failed; a real zero still names its list.
        const loaded = Object.keys(snapshot).length > 0;
        setState(loaded ? { status: 'ready', snapshot } : { status: 'unavailable' });
      })
      .catch(() => {
        if (alive) setState({ status: 'unavailable' });
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId, dataset]);
  return state;
}

export interface WidgetAddControl {
  state: WidgetAddState;
  add: () => Promise<void>;
}

export function useWidgetAdd(
  nonprofitId: string,
  conversationId: string | null,
  draft: WidgetPreviewDraft,
): WidgetAddControl {
  const [state, setState] = useState<WidgetAddState>({ phase: 'finding' });
  const args = draft.args;

  useEffect(() => {
    let alive = true;
    setState({ phase: 'finding' });
    intelligenceApi
      .listWorkItems(nonprofitId, { assistantKey: 'phil', limit: WORK_ITEM_SEARCH_LIMIT })
      .then((res) => {
        if (!alive) return;
        const rows = res.error ? null : res.data;
        setState(addStateForRow(matchStagedWidgetRow(rows, args)));
      })
      .catch(() => {
        if (alive) setState(addStateForRow(null));
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId, args]);

  const add = useCallback(async () => {
    if (state.phase !== 'ready' && state.phase !== 'refused') return;
    const workItemId = state.workItemId;
    setState({ phase: 'adding', workItemId });
    try {
      const result = await assistantActions.executeWorkItem(workItemId, {
        assistantKey: 'phil',
        conversationId,
      });
      if (result.success) {
        setState({ phase: 'added', note: 'Added. You can move or remove it from the card menu.' });
      } else {
        setState({ phase: 'refused', workItemId, note: result.message || ADD_FAILED });
      }
    } catch {
      setState({ phase: 'refused', workItemId, note: ADD_FAILED });
    }
  }, [state, conversationId]);

  return { state, add };
}
