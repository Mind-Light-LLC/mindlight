import { describe, expect, it } from 'vitest';
import {
  mapCardLayoutRow,
  mapCustomWorkspaceRow,
  mapStoreRow,
  parseSchemaColumns,
  requireScopeId,
  slugifyWorkspaceLabel,
  toWorkspacePatchRecord,
} from './stakeholderWorkspacesRows';

describe('stakeholderWorkspacesRows', () => {
  it('validates scope ids, slugs, schema columns, and row mappers', () => {
    expect(requireScopeId('  scope-1 ')).toBe('scope-1');
    expect(() => requireScopeId('   ')).toThrow(/No workspace scope/);
    expect(slugifyWorkspaceLabel('---')).toBe('workspace');
    expect(slugifyWorkspaceLabel('A'.repeat(90))).toHaveLength(63);
    expect(
      parseSchemaColumns([
        { key: 'stage', label: 'Stage', type: 'status', options: ['Open', 99] },
        { bad: true },
      ]),
    ).toEqual([{ key: 'stage', label: 'Stage', type: 'status', options: ['Open'] }]);

    const ws = mapCustomWorkspaceRow({
      id: 'ws-1',
      workspace_scope_id: 'p-1',
      scope_kind: 'principal',
      slug: 'track',
      label: 'Track',
      created_at: '2026-12-05T00:00:00Z',
    });
    expect(ws.iconName).toBe('Layers');
    expect(() => mapCustomWorkspaceRow(null)).toThrow(/not an object/);

    const row = mapStoreRow({
      id: 'r-1',
      workspace_id: 'ws-1',
      workspace_scope_id: 'p-1',
      row_data: { amount: 50, bad: { nested: true } },
      source_origin: 'csv',
      created_at: '2026-12-05T00:00:00Z',
    });
    expect(row.rowData).toEqual({ amount: 50, bad: null });

    const layout = mapCardLayoutRow({
      workspace_scope_id: 'p-1',
      room_key: 'home',
      card_key: 'needs-you',
      size_span: 'invalid',
      position_index: 2,
      hidden: true,
    });
    expect(layout.sizeSpan).toBe('2x1');
    expect(layout.hidden).toBe(true);

    expect(toWorkspacePatchRecord({ label: '  Renamed  ', sortOrder: 3 })).toEqual({
      label: 'Renamed',
      sort_order: 3,
    });
    expect(() => toWorkspacePatchRecord({})).toThrow(/Nothing to update/);
  });
});
