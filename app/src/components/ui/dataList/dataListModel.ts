/**
 * The pure half of the one list: sort, filter, paginate, with no React.
 *
 * Measured 2026-09-01: twelve `*Table.tsx` files in the product and no shared
 * base. Sorting lived in one (Donors), pagination in one (Team staff), and a
 * third answered the same problem with `.slice(0, 50)` and a line of copy.
 * Filtering ran in five different parents. Every table that wanted any of
 * this either copied it or went without, which is how the Volunteers roster
 * shipped unpaginated beside a paginated Staff roster in the same tab.
 *
 * These functions are the contract every list shares (C7 in
 * docs/product/DASHBOARD_CONTRACT.md). `useDataList` wraps them for React;
 * `DataListHeader` and `DataListPager` draw the two controls.
 */

export type SortDir = 'asc' | 'desc';

export interface SortState<K extends string = string> {
  by: K | null;
  dir: SortDir;
}

export interface DataListColumn<Row, K extends string = string> {
  key: K;
  label: React.ReactNode;
  align?: 'left' | 'right';
  /** How to read this column for sorting. A column with neither this nor `sortable` only labels. */
  sortValue?: (row: Row) => string | number | Date | null | undefined;
  /** Sortable even without `sortValue`, for a header whose sorting runs elsewhere (a hook that owns the rows). */
  sortable?: boolean;
  /** The direction a fresh click on this column sorts by. Money and dates read best descending. */
  defaultDir?: SortDir;
}

type SortValue = string | number | Date | null | undefined;

export function isSortable<Row, K extends string>(column: DataListColumn<Row, K>): boolean {
  return column.sortable ?? Boolean(column.sortValue);
}

/** Empty values sort last in both directions; numbers numerically; strings by locale. */
export function compareValues(a: SortValue, b: SortValue): number {
  const aEmpty = a == null || a === '';
  const bEmpty = b == null || b === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  const av = a instanceof Date ? a.getTime() : a;
  const bv = b instanceof Date ? b.getTime() : b;
  if (typeof av === 'number' && typeof bv === 'number') return av - bv;
  return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
}

export function sortRows<Row, K extends string>(
  rows: readonly Row[],
  sort: SortState<K>,
  columns: readonly DataListColumn<Row, K>[],
): Row[] {
  if (!sort.by) return [...rows];
  const column = columns.find((c) => c.key === sort.by);
  if (!column?.sortValue) return [...rows];
  const read = column.sortValue;
  const sign = sort.dir === 'asc' ? 1 : -1;
  // Stable: ties keep their incoming order, and empties stay last regardless of direction.
  return rows
    .map((row, index) => ({ row, index, value: read(row) }))
    .sort((x, y) => {
      const xEmpty = x.value == null || x.value === '';
      const yEmpty = y.value == null || y.value === '';
      if (xEmpty !== yEmpty) return xEmpty ? 1 : -1;
      const c = compareValues(x.value, y.value) * sign;
      return c !== 0 ? c : x.index - y.index;
    })
    .map((entry) => entry.row);
}

/** Clicking the active column flips it; clicking another column starts at its default. */
export function toggleSort<K extends string>(
  sort: SortState<K>,
  key: K,
  defaultDir: SortDir = 'asc',
): SortState<K> {
  if (sort.by === key) return { by: key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
  return { by: key, dir: defaultDir };
}

/** Case-insensitive substring match over whatever text the caller says a row is made of. */
export function filterRows<Row>(
  rows: readonly Row[],
  query: string,
  searchText: (row: Row) => string,
): Row[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...rows];
  return rows.filter((row) => searchText(row).toLowerCase().includes(q));
}

export interface PageSlice<Row> {
  rows: Row[];
  /** 0-based, clamped to the last page. */
  page: number;
  totalPages: number;
  /** 1-based, 0 when the list is empty. */
  rangeStart: number;
  rangeEnd: number;
  total: number;
}

export function paginate<Row>(
  rows: readonly Row[],
  page: number,
  pageSize: number,
): PageSlice<Row> {
  const total = rows.length;
  const size = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(Math.max(0, Math.floor(page)), totalPages - 1);
  const start = safePage * size;
  const slice = rows.slice(start, start + size);
  return {
    rows: slice,
    page: safePage,
    totalPages,
    rangeStart: total === 0 ? 0 : start + 1,
    rangeEnd: total === 0 ? 0 : start + slice.length,
    total,
  };
}
