import { describe, expect, it } from 'vitest';

import type { FinancialTransaction } from '@/types/financials';
import { buildWaitingFace, type WaitingFaceInput } from './waitingFace';

const ASOF = new Date('2026-11-09T12:00:00Z');

const expense = (amount: number, coded = false): FinancialTransaction => ({
  nonprofit_id: 'org-1',
  amount,
  transaction_date: '2026-11-01',
  transaction_type: 'expense',
  ...(coded ? { program_id: 'p1', category: 'Supplies' } : {}),
});

function waitingInput(over: Partial<WaitingFaceInput> = {}): WaitingFaceInput {
  return {
    readiness: { state: 'ready', retry: async () => undefined },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { cashKnown: false } as WaitingFaceInput['cash'],
    transactions: [expense(40), expense(60), expense(80, true)],
    donations: [{ id: 'g1', amount: 50, status: 'completed', created_at: '2026-11-02T00:00:00Z' }],
    canOpenDonors: true,
    ...over,
  };
}

describe('buildWaitingFace', () => {
  it("sums today's Needs you counts, one segment per kind of work", () => {
    const face = buildWaitingFace(waitingInput(), ASOF);
    expect(face).toMatchObject({ state: 'ready', count: 4 });
    expect(face.segments.map((segment) => [segment.key, segment.count])).toEqual([
      ['balances', 1],
      ['coding', 2],
      ['thanks', 1],
    ]);
    expect(face.line).toBe('cash balances to record · 2 transactions to code · 1 gift to thank');
    expect(face.note).toBe('How long each item has waited is not recorded yet.');
  });

  it('drops the thank-you item when the Donors workspace cannot be opened', () => {
    expect(buildWaitingFace(waitingInput({ canOpenDonors: false }), ASOF).count).toBe(3);
  });

  it('counts gifts thanked or older than 30 days out', () => {
    const donations = [
      { id: 'g2', amount: 50, status: 'completed', created_at: '2026-09-01T00:00:00Z' },
      { id: 'g3', amount: 50, created_at: '2026-11-03T00:00:00Z', thanked_at: '2026-11-04' },
    ];
    expect(buildWaitingFace(waitingInput({ donations }), ASOF).count).toBe(3);
  });

  it('says so when nothing is waiting', () => {
    const clear = waitingInput({
      cash: { cashKnown: true } as WaitingFaceInput['cash'],
      transactions: [expense(80, true)],
      donations: [],
    });
    expect(buildWaitingFace(clear, ASOF)).toMatchObject({
      state: 'ready',
      count: 0,
      line: 'Nothing is waiting on you.',
      note: null,
    });
  });

  it('reports a failed read as an error, never as nothing waiting', () => {
    for (const failed of [
      { cash: false, transactions: true, revenueMix: false },
      { cash: false, transactions: false, revenueMix: true },
    ]) {
      expect(buildWaitingFace(waitingInput({ readFailures: failed }), ASOF)).toMatchObject({
        state: 'error',
        count: null,
        segments: [],
      });
    }
    const errored = { state: 'error' as const, retry: async () => undefined };
    expect(buildWaitingFace(waitingInput({ readiness: errored }), ASOF).state).toBe('error');
    const loading = { state: 'loading' as const, retry: async () => undefined };
    expect(buildWaitingFace(waitingInput({ readiness: loading }), ASOF)).toMatchObject({
      state: 'loading',
      count: null,
    });
  });
});
