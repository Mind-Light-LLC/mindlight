import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import {
  applyView,
  LEDGER_QUERY_PARAM,
  LEDGER_VIEW_PARAM,
  resolveView,
  viewParams,
  type LedgerView,
} from '../utils/ledgerViewModel';

/**
 * A finance list's active view and search, held in the URL.
 *
 * The URL is the state, not a mirror of it: there is no local copy to drift.
 * A reader can bookmark the slice they care about, and a director can paste
 * "the unreceipted spend" into a message and have it open on that screen.
 *
 * Every write goes through `setSearchParams` with `replace: true`. A filter
 * click is not navigation, and pushing history for each one would leave the
 * back button walking through a dozen filter states before it leaves the tab.
 *
 * Params other than `view` and `q` are preserved untouched, which matters
 * because the dashboard shell owns `tab` in the same query string (D1.5b).
 */
export interface UseLedgerViewResult<Row> {
  view: LedgerView<Row>;
  views: readonly LedgerView<Row>[];
  setViewId: (id: string) => void;
  query: string;
  setQuery: (q: string) => void;
  /** Rows after the view predicate. Search stays with the list kit. */
  visible: Row[];
  /**
   * True when the URL named a view that no longer exists. The caller SAYS so
   * rather than quietly showing a different list than the link asked for.
   */
  unknownViewId: string | null;
}

export function useLedgerView<Row>(
  views: readonly LedgerView<Row>[],
  rows: readonly Row[],
): UseLedgerViewResult<Row> {
  const [searchParams, setSearchParams] = useSearchParams();

  const rawView = searchParams.get(LEDGER_VIEW_PARAM);
  const query = searchParams.get(LEDGER_QUERY_PARAM) ?? '';

  const resolved = useMemo(() => resolveView(views, rawView), [views, rawView]);
  const defaultViewId = views[0]?.id ?? 'all';

  const write = useCallback(
    (nextViewId: string, nextQuery: string) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(
            viewParams(nextViewId, nextQuery, defaultViewId),
          )) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams, defaultViewId],
  );

  const setViewId = useCallback((id: string) => write(id, query), [write, query]);
  const setQuery = useCallback(
    (q: string) => write(resolved.view.id, q),
    [write, resolved.view.id],
  );

  const visible = useMemo(() => applyView(rows, resolved.view), [rows, resolved.view]);

  return {
    view: resolved.view,
    views,
    setViewId,
    query,
    setQuery,
    visible,
    unknownViewId: resolved.recognised ? null : resolved.requestedId,
  };
}
