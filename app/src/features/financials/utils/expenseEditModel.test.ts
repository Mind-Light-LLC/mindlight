import { describe, it, expect } from 'vitest';
import {
  ATTRIBUTION_FIELDS,
  canEditField,
  editPermissionFor,
  isManualEntry,
  sanitizeExpensePatch,
  SOURCE_OF_TRUTH_FIELDS,
} from './expenseEditModel';

describe('isManualEntry', () => {
  it('treats an absent source as ours', () => {
    expect(isManualEntry(null)).toBe(true);
    expect(isManualEntry(undefined)).toBe(true);
    expect(isManualEntry('manual')).toBe(true);
  });

  it('does not treat seed data as ours to edit', () => {
    expect(isManualEntry('seed')).toBe(false);
  });

  it('recognises connector sources', () => {
    expect(isManualEntry('quickbooks')).toBe(false);
    expect(isManualEntry('plaid')).toBe(false);
  });
});

describe('a manual entry', () => {
  const manual = { id: '1', source: 'manual' };

  it('is fully editable, because we are the book of record', () => {
    const p = editPermissionFor(manual);
    expect(p.editable).toEqual([...ATTRIBUTION_FIELDS, ...SOURCE_OF_TRUTH_FIELDS]);
    expect(p.readOnly).toEqual([]);
    expect(p.readOnlyReason).toBeNull();
  });

  it('can be deleted, so a duplicate is not permanent', () => {
    expect(editPermissionFor(manual).canDelete).toBe(true);
  });
});

describe('a connector-sourced row', () => {
  const synced = { id: '2', source: 'quickbooks' };

  it('keeps attribution editable, because the program is our dimension', () => {
    // QuickBooks does not know which of your programs a payment belongs to.
    for (const f of ATTRIBUTION_FIELDS) expect(canEditField(synced, f)).toBe(true);
  });

  it('locks the facts the source owns', () => {
    for (const f of SOURCE_OF_TRUTH_FIELDS) expect(canEditField(synced, f)).toBe(false);
  });

  it('explains why, naming the source', () => {
    const p = editPermissionFor(synced);
    expect(p.readOnlyReason).toContain('quickbooks');
    expect(p.readOnlyReason).toContain('overwritten on the next sync');
    expect(p.readOnlyReason).toContain('Change them at the source');
  });

  it('cannot be deleted, since the next sync would bring it back', () => {
    const p = editPermissionFor(synced);
    expect(p.canDelete).toBe(false);
    expect(p.deleteReason).toContain('bring it back on the next sync');
  });
});

describe('a row in a closed period', () => {
  const locked = { id: '3', source: 'manual', locked: true };

  it('is frozen entirely, even though it is a manual entry', () => {
    const p = editPermissionFor(locked);
    expect(p.editable).toEqual([]);
    expect(p.canDelete).toBe(false);
  });

  it('points at reopening the period rather than just refusing', () => {
    // The database trigger will reject the write anyway; the UI should not
    // offer an edit it knows is going to bounce.
    expect(editPermissionFor(locked).readOnlyReason).toContain('Reopen the period');
  });
});

describe('sanitizeExpensePatch', () => {
  it('drops source-owned fields from a patch on a synced row', () => {
    const { allowed, rejected } = sanitizeExpensePatch(
      { source: 'plaid' },
      { program_id: 'p1', amount: 999, vendor_name: 'Typo Inc' },
    );
    expect(allowed).toEqual({ program_id: 'p1' });
    expect(rejected).toEqual(['amount', 'vendor_name']);
  });

  it('keeps everything on a manual row', () => {
    const { allowed, rejected } = sanitizeExpensePatch(
      { source: 'manual' },
      { amount: 120, category: 'Occupancy' },
    );
    expect(allowed).toEqual({ amount: 120, category: 'Occupancy' });
    expect(rejected).toEqual([]);
  });

  it('passes through fields this model does not govern', () => {
    // updated_at and friends are not the model's business.
    const { allowed } = sanitizeExpensePatch(
      { source: 'quickbooks' },
      { updated_at: 'now', program_id: 'p2' },
    );
    expect(allowed).toEqual({ updated_at: 'now', program_id: 'p2' });
  });

  it('rejects every governed field on a locked row', () => {
    const { allowed, rejected } = sanitizeExpensePatch(
      { source: 'manual', locked: true },
      { program_id: 'p1', amount: 5 },
    );
    expect(allowed).toEqual({});
    expect(rejected).toEqual(['program_id', 'amount']);
  });
});
