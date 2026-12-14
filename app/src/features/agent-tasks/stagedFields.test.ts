import { describe, expect, it } from 'vitest';
import { parseStagedFields, stagedEdits } from './stagedFields';

/** Which staged values a person may correct in place, and how an edit is typed. */

const DRAFT = {
  kind: 'phil_staged_action',
  executor: 'assistant_action',
  taskAction: {
    target: 'sid-expense-intake',
    args: {
      vendor: 'Acme Suply',
      amount: 1250,
      paid: false,
      tags: ['ops'],
      __from: { read: 'failed' },
      operation_key: 'k-1',
    },
  },
};

describe('parseStagedFields', () => {
  it('offers scalar values only, never reserved keys', () => {
    expect(parseStagedFields(DRAFT).map((f) => [f.key, f.type])).toEqual([
      ['vendor', 'text'],
      ['amount', 'number'],
      ['paid', 'checkbox'],
    ]);
    expect(
      parseStagedFields({ ...DRAFT, kind: 'phil_v3_staged_action' }).map((f) => f.key),
    ).toEqual(['vendor', 'amount', 'paid']);
    expect(parseStagedFields({ executor: 'edge_action' })).toEqual([]);
  });

  it('hides id keys and uuid values from the editor', () => {
    const fields = parseStagedFields({
      kind: 'phil_v3_staged_action',
      taskAction: {
        args: {
          program_id: '550e8400-e29b-41d4-a716-446655440000',
          vendor: 'Acme',
          note: '550e8400-e29b-41d4-a716-446655440111',
        },
      },
    });
    expect(fields.map((field) => field.key)).toEqual(['vendor']);
    expect(fields.map((field) => field.label).join(' ')).not.toMatch(/Program id/i);
  });

  it('types an edited number and refuses one that is not a number', () => {
    const fields = parseStagedFields(DRAFT);
    expect(stagedEdits(fields, { amount: '$1,520', vendor: 'Acme Suply' })).toEqual({
      ok: true,
      edits: { amount: 1520 },
    });
    expect(stagedEdits(fields, { amount: 'a lot' }).ok).toBe(false);
  });

  it('infers number and date types when scalar fields are null', () => {
    const nullDraft = {
      kind: 'phil_v3_staged_action',
      executor: 'assistant_action',
      taskAction: {
        target: 'expense_request_create',
        args: {
          description: 'Receipt',
          amount_cents: null,
          amount_awarded: null,
          amount: null,
          expense_date: null,
          gift_date: null,
          project_period_start: null,
          project_period_end: null,
          report_due_date: null,
          deadline: null,
          vendor: null,
        },
      },
    };
    const fields = parseStagedFields(nullDraft);
    expect(fields.map((f) => [f.key, f.type])).toEqual([
      ['description', 'text'],
      ['amount_cents', 'number'],
      ['amount_awarded', 'number'],
      ['amount', 'number'],
      ['expense_date', 'date'],
      ['gift_date', 'date'],
      ['project_period_start', 'date'],
      ['project_period_end', 'date'],
      ['report_due_date', 'date'],
      ['deadline', 'date'],
      ['vendor', 'text'],
    ]);
    expect(stagedEdits(fields, { amount_cents: '14489', expense_date: '2026-11-15' })).toEqual({
      ok: true,
      edits: { amount_cents: 14489, expense_date: '2026-11-15' },
    });
  });
});
