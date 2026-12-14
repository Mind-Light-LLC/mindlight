import { describe, expect, it } from 'vitest';
import { cardRow } from './widgetTestClient';
import {
  COL_SPAN_MAX,
  ROW_SPAN_MAX,
  isCardSize,
  sortPlacements,
  toPlacement,
  toPlacements,
  validScope,
} from './workspaceWorkflowPlacementRows';

const row = (overrides: Record<string, unknown> = {}) => cardRow('runway', overrides);

const parse = (value: unknown) => toPlacement(value, 'org-a', 'financials', null);
const parseAll = (rows: unknown) => toPlacements(rows, 'org-a', 'financials', null);

describe('workspace workflow placement rows', () => {
  it('reads a saved size, and null as the default size', () => {
    expect(parse(row({ col_span: 2, row_span: 3 }))).toMatchObject({
      key: 'runway',
      colSpan: 2,
      rowSpan: 3,
    });
    expect(parse(row())).toMatchObject({ colSpan: null, rowSpan: null });
  });

  it('refuses a size the grid cannot hold, and a row with no size columns', () => {
    for (const bad of [0, 5, 1.5, '2', undefined]) {
      expect(parse(row({ col_span: bad })), String(bad)).toBeNull();
    }
    expect(parse(row({ row_span: ROW_SPAN_MAX + 1 }))).toBeNull();
    expect(isCardSize(COL_SPAN_MAX, ROW_SPAN_MAX)).toBe(true);
    expect(isCardSize(null, null)).toBe(true);
    expect(isCardSize(COL_SPAN_MAX + 1, 1)).toBe(false);
    expect(isCardSize(1, ROW_SPAN_MAX + 1)).toBe(false);
  });

  it('leaves out a card this build does not know and keeps the rest', () => {
    const newer = row({ id: 'placement-2', workflow_key: 'a-card-from-a-newer-build' });
    expect(parseAll([row(), newer])?.map((item) => item.key)).toEqual(['runway']);
    expect(parse(newer)).toBeNull();
  });

  it('refuses the whole read when a row is malformed or from another scope', () => {
    expect(parseAll([row(), row({ position: 1000 })])).toBeNull();
    expect(parseAll([row({ nonprofit_id: 'org-b' })])).toBeNull();
    expect(parseAll([row({ workspace_tab: 'grants' })])).toBeNull();
    expect(parseAll([row({ workspace_tab: 'settings' })])).toBeNull();
    expect(parseAll([row({ page_id: 'page-1' })])).toBeNull();
    expect(parseAll({ rows: [] })).toBeNull();
    expect(parseAll([])).toEqual([]);
  });

  it('reads Home rows, which never carry a saved page', () => {
    const home = row({ workspace_tab: 'home', workflow_key: 'finances.runway' });
    expect(toPlacement(home, 'org-a', 'home', null)?.key).toBe('finances.runway');
    expect(validScope('org-a', 'home', null)).toBe(true);
    expect(validScope('org-a', 'home', 'page-1')).toBe(false);
    expect(validScope('org-a', 'grants', 'page-1')).toBe(true);
    expect(validScope(' ', 'grants', null)).toBe(false);
    expect(validScope('org-a', 'grants', ' ')).toBe(false);
  });

  it('orders cards pinned first, then by position, then oldest first', () => {
    const rows = parseAll([
      row({ id: 'c', workflow_key: 'income', position: 1, created_at: '2026-11-10T03:00:00Z' }),
      row({ id: 'b', workflow_key: 'funds', position: 1 }),
      row({ id: 'a', workflow_key: 'runway', position: 0 }),
      row({ id: 'd', workflow_key: 'tax', position: 9, pinned: true }),
    ]);
    expect(sortPlacements(rows ?? []).map((item) => item.key)).toEqual([
      'tax',
      'runway',
      'funds',
      'income',
    ]);
  });
});
