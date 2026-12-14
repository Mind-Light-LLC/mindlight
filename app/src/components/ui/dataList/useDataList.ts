import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  filterRows,
  paginate,
  sortRows,
  toggleSort,
  type DataListColumn,
  type PageSlice,
  type SortDir,
  type SortState,
} from './dataListModel';

export interface UseDataListOptions<Row, K extends string> {
  rows: readonly Row[];
  columns: readonly DataListColumn<Row, K>[];
  /** Where the list opens. Defaults to unsorted. */
  initialSort?: SortState<K>;
  /** Page size; omit for an unpaginated list (one page of everything). */
  pageSize?: number;
  /** What text a row is made of, for the search box. Omit for a list with no search. */
  searchText?: (row: Row) => string;
}

export interface DataListState<Row, K extends string> extends PageSlice<Row> {
  sort: SortState<K>;
  onToggleSort: (key: K) => void;
  query: string;
  setQuery: (query: string) => void;
  onPrev: () => void;
  onNext: () => void;
  setPage: (page: number) => void;
  /** Rows after search and sort, before the page slice. */
  all: Row[];
}

/**
 * Search, sort, and paginate one list, in that order, in React.
 *
 * The page snaps back to the first whenever the search or sort changes, and
 * the slice clamps itself when the rows shrink underneath it (a filter, a
 * delete), so a pager can never point past the end.
 */
export function useDataList<Row, K extends string>({
  rows,
  columns,
  initialSort,
  pageSize,
  searchText,
}: UseDataListOptions<Row, K>): DataListState<Row, K> {
  const [sort, setSort] = useState<SortState<K>>(initialSort ?? { by: null, dir: 'asc' });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const all = useMemo(() => {
    const searched = searchText ? filterRows(rows, query, searchText) : [...rows];
    return sortRows(searched, sort, columns);
  }, [rows, query, sort, columns, searchText]);

  useEffect(() => {
    setPage(0);
  }, [query, sort]);

  const slice = useMemo(
    () => paginate(all, page, pageSize ?? Math.max(1, all.length)),
    [all, page, pageSize],
  );

  const onToggleSort = useCallback(
    (key: K) => {
      const column = columns.find((c) => c.key === key);
      const defaultDir: SortDir = column?.defaultDir ?? 'asc';
      setSort((current) => toggleSort(current, key, defaultDir));
    },
    [columns],
  );

  const onPrev = useCallback(() => setPage((p) => Math.max(0, p - 1)), []);
  const onNext = useCallback(
    () => setPage((p) => Math.min(slice.totalPages - 1, p + 1)),
    [slice.totalPages],
  );

  return { ...slice, sort, onToggleSort, query, setQuery, onPrev, onNext, setPage, all };
}
