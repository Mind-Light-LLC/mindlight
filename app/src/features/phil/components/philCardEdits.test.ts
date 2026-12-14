import { describe, expect, it } from 'vitest';
import { applyCardEdits, diffCardEdits } from './philCardEdits';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';

/** The pure half of card edits: what counts as a change, what is refused, how it is patched. */

const STAGED: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Record the vendor bill',
  actionKind: 'assistant_action',
  target: 'sid-expense-intake',
  args: { vendor: 'Acme Suply', amount: 1250, tags: ['ops', 'q4'], due_date: '2026-12-01' },
  risk: 'commits_on_approve',
};
const OPEN: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 1,
  intent: 'Open Finances',
  actionKind: 'navigate',
  target: 'financials',
  args: { label: 'Open Finances' },
  risk: 'read_only',
};

function billCard(): PhilCard {
  return {
    id: 'bill-1',
    kind: 'form',
    title: 'Record vendor bill',
    fields: [
      { key: 'vendor', label: 'Vendor', type: 'text', value: 'Acme Suply', required: true },
      { key: 'amount', label: 'Amount', type: 'number', value: 1250 },
      { key: 'tags', label: 'Tags', type: 'text', value: 'ops, q4' },
      { key: 'due_date', label: 'Due date', type: 'date', value: '2026-12-01' },
    ],
    actions: [STAGED, OPEN],
  };
}

describe('diffCardEdits', () => {
  const fields = billCard().fields ?? [];

  it('refuses a number that is not a number and a malformed date', () => {
    const result = diffCardEdits(fields, { amount: 'twelve', due_date: '12/01/2026' });
    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(Object.keys(result.errors).sort()).toEqual(['amount', 'due_date']);
    }
  });

  it('reads a typed dollar amount as a number', () => {
    expect(diffCardEdits(fields, { amount: '$1,520' })).toEqual({
      ok: true,
      changes: [{ key: 'amount', label: 'Amount', from: 1250, to: 1520 }],
    });
  });

  it('refuses an option the card does not offer', () => {
    const select = [{ key: 'tier', label: 'Tier', type: 'select' as const, options: ['a', 'b'] }];
    expect(diffCardEdits(select, { tier: 'z' }).ok).toBe(false);
  });
});

describe('applyCardEdits', () => {
  it('patches a form_patch inside args.patch and leaves navigation alone', () => {
    const patchAction: TaskActionV1 = {
      ...STAGED,
      actionKind: 'form_patch',
      target: 'program_work_builder',
      args: { patch: { name: 'Old' } },
      risk: 'draft',
    };
    const [patched, nav] = applyCardEdits(
      [patchAction, OPEN],
      [{ key: 'name', label: 'Name', from: 'Old', to: 'New' }],
    );
    expect(patched.args).toEqual({ patch: { name: 'New' } });
    expect(nav).toBe(OPEN);
  });
});
