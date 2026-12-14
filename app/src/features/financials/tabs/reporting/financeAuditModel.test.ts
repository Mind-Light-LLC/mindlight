import { describe, expect, it } from 'vitest';
import type { FinanceAuditReceipt } from '@api';
import { actionOf, actorOf, changesOf, formatValue, toAuditTrailEntry } from './financeAuditModel';

const base: FinanceAuditReceipt = {
  id: 'r-1',
  created_at: '2026-09-11T20:00:00.000Z',
  user_id: 'u-1',
  nonprofit_id: 'org-a',
  action: 'vendor_invoices_update',
  status: 'completed',
  original_data: { id: 'inv-1', amount: 1234, updated_at: 'x', vendor_name: 'Acme' },
  proposed_data: { id: 'inv-1', amount: 4321, updated_at: 'y', vendor_name: 'Acme' },
  actor_kind: 'human',
  metadata: {
    source: 'finance-db-trigger',
    entity_type: 'vendor_invoices',
    entity_id: 'inv-1',
    changed_fields: ['amount', 'updated_at'],
  },
};

const names = (userId: string) => (userId === 'u-1' ? 'Brandy Muniz' : null);

describe('finance audit model', () => {
  it('reads the verb off the action and shows an update as field, before, after', () => {
    expect(actionOf(base)).toBe('update');
    expect(changesOf(base)).toEqual([{ field: 'amount', before: '1234', after: '4321' }]);
  });

  it('summarizes a creation from the after image and a deletion from the before image', () => {
    const created = {
      ...base,
      action: 'budgets_insert',
      original_data: null,
      proposed_data: { id: 'b-1', name: 'FY26', amount: 50000, notes: 'x', nonprofit_id: 'org-a' },
      metadata: { ...base.metadata, entity_type: 'budgets', changed_fields: [] },
    };
    expect(changesOf(created)).toEqual([
      { field: 'name', before: '', after: 'FY26' },
      { field: 'amount', before: '', after: '50000' },
      { field: 'notes', before: '', after: 'x' },
    ]);
    const deleted = {
      ...created,
      action: 'budgets_delete',
      original_data: created.proposed_data,
      proposed_data: null,
    };
    expect(changesOf(deleted)[0]).toEqual({ field: 'name', before: 'FY26', after: '' });
  });

  it('names the person when the team knows them and never calls a person system', () => {
    expect(actorOf(base, names)).toEqual({ actor: 'Brandy Muniz', actorKind: 'human' });
    expect(actorOf({ ...base, user_id: 'u-9' }, names)).toEqual({
      actor: 'A team member',
      actorKind: 'human',
    });
    expect(actorOf({ actor_kind: 'system:finance', user_id: null }, names)).toEqual({
      actor: 'System import',
      actorKind: 'system',
    });
  });

  it('formats values the way a bookkeeper reads them', () => {
    expect(formatValue(null)).toBe('empty');
    expect(formatValue(true)).toBe('yes');
    expect(formatValue(12.5)).toBe('12.50');
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
    expect(formatValue('x'.repeat(100))).toHaveLength(80);
  });

  it('builds one entry with the table label and the action label', () => {
    const entry = toAuditTrailEntry(base, names);
    expect(entry).toMatchObject({
      id: 'r-1',
      actor: 'Brandy Muniz',
      tableLabel: 'Vendor invoices',
      action: 'update',
      actionLabel: 'Changed',
      entityId: 'inv-1',
    });
  });
});
