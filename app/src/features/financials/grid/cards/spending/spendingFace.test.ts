import { describe, expect, it } from 'vitest';

import type { FinancialTransaction } from '@/types/financials';
import { buildSpendingFace, type SpendingFaceInput } from './spendingFace';

const charge = (
  id: string,
  amount: number,
  over: Partial<FinancialTransaction> = {},
): FinancialTransaction => ({
  id,
  nonprofit_id: 'org-1',
  amount,
  transaction_date: '2026-11-02',
  transaction_type: 'expense',
  ...over,
});

const sorted = (id: string, amount: number, program: string) =>
  charge(id, amount, { program_area: program, category: 'Supplies' });

/** Three charges to sort (one from the bank feed), two sorted, one matched, one gift. */
const CHARGES: FinancialTransaction[] = [
  charge('c1', 40, { description: 'POS 4411 OFFICE DEPOT' }),
  charge('c2', 60.5, { vendor_name: 'Sysco', description: 'ACH SYSCO 0091' }),
  charge('c3', 120, { source: 'plaid', vendor_name: 'Pacific Property' }),
  sorted('s1', 900, 'After School'),
  sorted('s2', 300, 'Mentoring'),
  charge('m1', 250, { match_kind: 'vendor_invoice', matched_vendor_invoice_id: 'inv-1' }),
  charge('g1', 500, { transaction_type: 'income' }),
];

function input(over: Partial<SpendingFaceInput> = {}): SpendingFaceInput {
  return {
    readiness: { state: 'ready', retry: async () => undefined },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    transactions: CHARGES,
    ...over,
  };
}

describe('buildSpendingFace', () => {
  it("counts the charges to sort by the Inbox's rule, with what they add up to", () => {
    expect(buildSpendingFace(input(), '1x1')).toMatchObject({
      state: 'ready',
      open: 3,
      unit: 'charges',
      line: 'need a program or category · $221',
      progress: '3 of 6 sorted',
      charges: [],
      more: 0,
      uses: [],
    });
  });

  it("lists the charges in the Inbox's order, bank feed first, as many as the size holds", () => {
    const wide = buildSpendingFace(input(), 'wide');
    expect(wide.charges.map((row) => [row.label, row.amount])).toEqual([
      ['Pacific Property', 120],
      ['POS 4411 OFFICE DEPOT', 40],
    ]);
    expect(wide.more).toBe(1);
    const tall = buildSpendingFace(input(), 'tall');
    expect(tall.charges.map((row) => row.key)).toEqual(['c3', 'c1', 'c2']);
    expect(tall.charges[2].label).toBe('Sysco');
    expect(tall.more).toBe(0);
  });

  it('shows where the money went when large: programs by size, the rest, then what is not sorted', () => {
    const extra = [sorted('s3', 100, 'Youth Housing'), sorted('s4', 50, 'Food Pantry')];
    const face = buildSpendingFace(input({ transactions: [...CHARGES, ...extra] }), 'large');
    expect(face.uses.map((row) => [row.label, row.amount])).toEqual([
      ['After School', 900],
      ['Mentoring', 300],
      ['Youth Housing', 100],
      ['Other sorted spending', 300],
      ['Not yet sorted', 220.5],
    ]);
    expect(face.charges).toHaveLength(3);
  });

  it('says so in one sentence when every charge is sorted, and names one charge as one', () => {
    const done = buildSpendingFace(input({ transactions: [CHARGES[3]] }), 'tall');
    expect(done).toMatchObject({
      state: 'ready',
      open: 0,
      line: 'Every charge on record is sorted.',
      progress: '1 of 1 sorted',
      charges: [],
    });
    const single = buildSpendingFace(input({ transactions: [charge('c1', 40)] }), 'tall');
    expect(single).toMatchObject({ unit: 'charge', line: 'needs a program or category · $40' });
    expect(single.charges[0].label).toBe('No description recorded');
  });

  it('is empty with no spending on record, and reads a failed read as an error, never as none', () => {
    const gifts = buildSpendingFace(input({ transactions: [CHARGES[6]] }), 'tall');
    expect(gifts).toMatchObject({ state: 'empty', open: null, progress: null });
    expect(gifts.line).toBe('No spending is recorded yet, so there is nothing to sort.');
    const failed = { cash: false, transactions: true, revenueMix: false };
    expect(buildSpendingFace(input({ readFailures: failed }), 'tall')).toMatchObject({
      state: 'error',
      open: null,
      charges: [],
    });
    const errored = { state: 'error' as const, retry: async () => undefined };
    expect(buildSpendingFace(input({ readiness: errored }), 'tall').state).toBe('error');
    const loading = { state: 'loading' as const, retry: async () => undefined };
    expect(buildSpendingFace(input({ readiness: loading }), 'large')).toMatchObject({
      state: 'loading',
      open: null,
      uses: [],
    });
  });
});
