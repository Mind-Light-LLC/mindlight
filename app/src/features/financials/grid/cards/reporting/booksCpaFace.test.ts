import { describe, expect, it, vi } from 'vitest';
import { buildBooksCpaFace, type BooksCpaFaceInput } from './booksCpaFace';

function makeInput(overrides: Partial<BooksCpaFaceInput> = {}): BooksCpaFaceInput {
  return {
    readiness: { state: 'ready', retry: vi.fn() } as BooksCpaFaceInput['readiness'],
    readFailures: {},
    cash: { cashKnown: false } as BooksCpaFaceInput['cash'],
    transactions: [],
    funds: [],
    connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    trialBalance: { status: 'ready', lines: [], periodLabel: null, retry: vi.fn() },
    ...overrides,
  };
}

describe('buildBooksCpaFace', () => {
  it('returns loading state while readiness or trial balance is loading', () => {
    const face = buildBooksCpaFace(
      makeInput({
        trialBalance: { status: 'loading', lines: [], periodLabel: null, retry: vi.fn() },
      }),
    );
    expect(face.state).toBe('loading');
    expect(face.summary).toBeNull();
    expect(face.items).toEqual([]);
  });

  it('returns error state when trial balance or ledger reads fail', () => {
    const tbErr = buildBooksCpaFace(
      makeInput({
        trialBalance: { status: 'error', lines: [], periodLabel: null, retry: vi.fn() },
      }),
    );
    expect(tbErr.state).toBe('error');
    expect(tbErr.summary).toBeNull();

    const cashErr = buildBooksCpaFace(makeInput({ readFailures: { cash: true } }));
    expect(cashErr.state).toBe('error');
  });

  it('returns empty state when no bank, books, or transactions exist', () => {
    const face = buildBooksCpaFace(makeInput());
    expect(face.state).toBe('empty');
    expect(face.summary).toBeNull();
    expect(face.line).toContain('Connect Plaid or your accounting system');
  });

  it('maps passing and failing invariants to valid StencilTone and ChecklistState values', () => {
    const passing = buildBooksCpaFace(
      makeInput({
        cash: { cashKnown: true, bankBalance: 100000 } as BooksCpaFaceInput['cash'],
        connected: { stripe: true, plaid: true, quickbooks: true, donorPlatform: false },
        funds: [
          { id: 'f1', restriction_type: 'restricted', balance: 40000 },
        ] as BooksCpaFaceInput['funds'],
        transactions: [
          {
            id: 'qb-1',
            source: 'quickbooks',
            transaction_type: 'expense',
            transaction_date: '2026-11-28',
            amount: -1000,
            function_type: 'program',
            receipt_url: 'https://files.example/r.pdf',
          },
          {
            id: 'plaid-1',
            source: 'plaid',
            transaction_type: 'expense',
            transaction_date: '2026-11-28',
            amount: -1000,
          },
        ] as BooksCpaFaceInput['transactions'],
        trialBalance: {
          status: 'ready',
          periodLabel: 'Nov 2026',
          lines: [
            { account_name: 'Cash', debit: 100000, credit: 0 },
            { account_name: 'Net Assets', debit: 0, credit: 100000 },
          ],
          retry: vi.fn(),
        },
      }),
    );

    expect(passing.state).toBe('ready');
    expect(passing.summary?.cpaReady).toBe(true);
    expect(passing.items).toHaveLength(4);
    expect(passing.items.every((item) => item.state === 'done' && item.status?.tone === 'ok')).toBe(
      true,
    );

    const failing = buildBooksCpaFace(
      makeInput({
        cash: { cashKnown: true, bankBalance: 20000 } as BooksCpaFaceInput['cash'],
        funds: [
          { id: 'f1', restriction_type: 'restricted', balance: 50000 },
        ] as BooksCpaFaceInput['funds'],
        trialBalance: {
          status: 'ready',
          periodLabel: 'Nov 2026',
          lines: [
            { account_name: 'Cash', debit: 20000, credit: 0 },
            { account_name: 'Net Assets', debit: 0, credit: 19000 },
          ],
          retry: vi.fn(),
        },
      }),
    );

    expect(failing.state).toBe('ready');
    expect(failing.summary?.cpaReady).toBe(false);
    const tbItem = failing.items.find((i) => i.id === 'trial_balance');
    expect(tbItem?.state).toBe('due');
    expect(tbItem?.status?.tone).toBe('danger');
  });
});
