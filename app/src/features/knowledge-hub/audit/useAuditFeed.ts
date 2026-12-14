/**
 * Cursor-paginated audit feed over `orgActivityApi`. Filter changes reset the
 * cursor and rows; `loadMore` threads the per-source keyset cursor so the feed
 * pages beyond the old 80-row cap until both sources are exhausted.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  orgActivityApi,
  type OrgActivityCursor,
  type OrgActivityListBody,
  type OrgActivityListResult,
  type OrgActivityResult,
  type OrgActivityRow,
} from '@api';

export type AuditFeedFilter = 'all' | 'pending' | 'mine';

/** Injectable reader so tests never touch a live client. */
export interface AuditFeedReader {
  listOrgActivity: (
    input: OrgActivityListBody,
  ) => Promise<OrgActivityResult<OrgActivityListResult>>;
}

export interface AuditFeed {
  rows: OrgActivityRow[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  reload: () => Promise<void>;
}

const PAGE_SIZE = 30;

function bodyForFilter(
  nonprofitId: string,
  filter: AuditFeedFilter,
  cursor: OrgActivityCursor | null,
): OrgActivityListBody {
  return {
    nonprofitId,
    limit: PAGE_SIZE,
    cursor,
    scope: filter === 'mine' ? 'mine' : 'all',
    pendingOnly: filter === 'pending',
  };
}

export function useAuditFeed({
  isOpen,
  nonprofitId,
  filter,
  reader = orgActivityApi,
}: {
  isOpen: boolean;
  nonprofitId: string | undefined;
  filter: AuditFeedFilter;
  reader?: AuditFeedReader;
}): AuditFeed {
  const [rows, setRows] = useState<OrgActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const paging = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<OrgActivityCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  // Guards a stale first page landing after a filter change.
  const requestSeq = useRef(0);
  // Identity-stable reader access so an inline reader object cannot retrigger
  // the first-page effect on every render.
  const readerRef = useRef(reader);
  readerRef.current = reader;

  const loadFirstPage = useCallback(async () => {
    if (!isOpen || !nonprofitId) return;
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setLoading(true);
    setError(null);
    setRows([]);
    setHasMore(false);
    setLoadingMore(false);
    paging.current = false;
    cursorRef.current = null;
    try {
      const result = await readerRef.current.listOrgActivity(
        bodyForFilter(nonprofitId, filter, null),
      );
      if (requestSeq.current !== seq) return;
      if (result.error || !result.data) {
        setError(result.error?.message || 'Could not load the activity feed.');
        setRows([]);
        setHasMore(false);
        return;
      }
      setRows(result.data.rows);
      cursorRef.current = result.data.nextCursor;
      setHasMore(result.data.nextCursor !== null);
    } catch {
      if (requestSeq.current === seq) setError('Could not load the activity feed. Try again.');
    } finally {
      if (requestSeq.current === seq) setLoading(false);
    }
  }, [isOpen, nonprofitId, filter]);

  useEffect(() => {
    if (isOpen && nonprofitId) void loadFirstPage();
    return () => {
      requestSeq.current += 1;
    };
  }, [isOpen, nonprofitId, loadFirstPage]);

  const loadMore = useCallback(async () => {
    if (!isOpen || !nonprofitId || loading || paging.current || !cursorRef.current) return;
    const seq = requestSeq.current;
    paging.current = true;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await readerRef.current.listOrgActivity(
        bodyForFilter(nonprofitId, filter, cursorRef.current),
      );
      if (requestSeq.current !== seq) return;
      if (result.error || !result.data) {
        setError(result.error?.message || 'Could not load more activity.');
        return;
      }
      const page = result.data;
      setRows((current) => [...current, ...page.rows]);
      cursorRef.current = page.nextCursor;
      setHasMore(page.nextCursor !== null);
    } catch {
      if (requestSeq.current === seq) setError('Could not load more activity. Try again.');
    } finally {
      if (requestSeq.current === seq) {
        paging.current = false;
        setLoadingMore(false);
      }
    }
  }, [isOpen, nonprofitId, filter, loading]);

  return { rows, loading, loadingMore, error, hasMore, loadMore, reload: loadFirstPage };
}
