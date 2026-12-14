import { describe, expect, it } from 'vitest';
import {
  compareValues,
  filterRows,
  paginate,
  sortRows,
  toggleSort,
  type DataListColumn,
} from './dataListModel';

interface Row {
  name: string;
  total: number | null;
  last: string | null;
}

const rows: Row[] = [
  { name: 'Beatriz', total: 500, last: '2026-08-01' },
  { name: 'alan', total: null, last: '2026-07-15' },
  { name: 'Chen', total: 1200, last: null },
  { name: 'Dana', total: 500, last: '2026-06-30' },
];

const columns: DataListColumn<Row, 'name' | 'total' | 'last'>[] = [
  { key: 'name', label: 'Name', sortValue: (r) => r.name },
  { key: 'total', label: 'Total', align: 'right', sortValue: (r) => r.total, defaultDir: 'desc' },
  { key: 'last', label: 'Last gift', sortValue: (r) => (r.last ? new Date(r.last) : null) },
];

describe('compareValues', () => {
  it('orders numbers numerically and strings by locale, case-insensitively', () => {
    expect(compareValues(2, 10)).toBeLessThan(0);
    expect(compareValues('alan', 'Beatriz')).toBeLessThan(0);
    expect(compareValues('item 2', 'item 10')).toBeLessThan(0);
  });
  it('puts empties last', () => {
    expect(compareValues(null, 1)).toBeGreaterThan(0);
    expect(compareValues('', 'a')).toBeGreaterThan(0);
    expect(compareValues(undefined, null)).toBe(0);
  });
});

describe('sortRows', () => {
  it('sorts by the column, keeps ties in incoming order, and keeps empties last both ways', () => {
    const asc = sortRows(rows, { by: 'total', dir: 'asc' }, columns).map((r) => r.name);
    expect(asc).toEqual(['Beatriz', 'Dana', 'Chen', 'alan']);
    const desc = sortRows(rows, { by: 'total', dir: 'desc' }, columns).map((r) => r.name);
    expect(desc).toEqual(['Chen', 'Beatriz', 'Dana', 'alan']);
  });
  it('sorts dates and returns a copy when no sort is active', () => {
    const byLast = sortRows(rows, { by: 'last', dir: 'desc' }, columns).map((r) => r.name);
    expect(byLast).toEqual(['Beatriz', 'alan', 'Dana', 'Chen']);
    const untouched = sortRows(rows, { by: null, dir: 'asc' }, columns);
    expect(untouched).toEqual(rows);
    expect(untouched).not.toBe(rows);
  });
});

describe('toggleSort', () => {
  it('flips the active column and starts a new column at its default direction', () => {
    expect(toggleSort({ by: 'name', dir: 'asc' }, 'name')).toEqual({ by: 'name', dir: 'desc' });
    expect(toggleSort({ by: 'name', dir: 'desc' }, 'total', 'desc')).toEqual({
      by: 'total',
      dir: 'desc',
    });
  });
});

describe('filterRows', () => {
  it('matches case-insensitively over the caller-defined text and passes everything through on blank', () => {
    const text = (r: Row) => `${r.name} ${r.total ?? ''}`;
    expect(filterRows(rows, 'AL', text).map((r) => r.name)).toEqual(['alan']);
    expect(filterRows(rows, '500', text).map((r) => r.name)).toEqual(['Beatriz', 'Dana']);
    expect(filterRows(rows, '   ', text)).toHaveLength(4);
  });
});

describe('paginate', () => {
  it('slices, reports a 1-based range, and clamps a page past the end', () => {
    const p0 = paginate(rows, 0, 3);
    expect(p0.rows.map((r) => r.name)).toEqual(['Beatriz', 'alan', 'Chen']);
    expect([p0.rangeStart, p0.rangeEnd, p0.total, p0.totalPages]).toEqual([1, 3, 4, 2]);
    const past = paginate(rows, 9, 3);
    expect(past.page).toBe(1);
    expect(past.rows.map((r) => r.name)).toEqual(['Dana']);
    expect([past.rangeStart, past.rangeEnd]).toEqual([4, 4]);
  });
  it('is honest about an empty list', () => {
    const empty = paginate([], 0, 25);
    expect([empty.rangeStart, empty.rangeEnd, empty.total, empty.totalPages]).toEqual([0, 0, 0, 1]);
  });
});
