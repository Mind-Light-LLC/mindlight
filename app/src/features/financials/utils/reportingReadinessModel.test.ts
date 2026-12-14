import { describe, expect, it } from 'vitest';
import {
  buildReportingReadiness,
  countGrantsNeedingAttention,
  countUncodedExpenses,
  countUnthankedGifts,
  reportingReadinessTotal,
} from './reportingReadinessModel';

const asOf = new Date('2026-07-09T12:00:00.000Z');

describe('countUncodedExpenses', () => {
  it('counts expenses missing program or category', () => {
    expect(
      countUncodedExpenses([
        { transaction_type: 'expense', program_id: null, category: null },
        { transaction_type: 'expense', program_id: 'p1', category: 'rent' },
        { transaction_type: 'income', program_id: null, category: null },
      ]),
    ).toBe(1);
  });
});

describe('countGrantsNeedingAttention', () => {
  it('flags awarded grants without program_id', () => {
    expect(
      countGrantsNeedingAttention(
        [
          { status: 'awarded', program_id: null },
          { status: 'awarded', program_id: 'prog-1' },
        ],
        asOf,
      ),
    ).toBe(1);
  });

  it('flags pipeline grants with deadline inside window', () => {
    expect(
      countGrantsNeedingAttention(
        [
          { status: 'drafting', deadline: '2026-07-20', program_id: null },
          { status: 'drafting', deadline: '2026-12-01', program_id: null },
        ],
        asOf,
      ),
    ).toBe(1);
  });
});

describe('countUnthankedGifts', () => {
  it('counts recent completed gifts without thanked_at', () => {
    expect(
      countUnthankedGifts(
        [
          { status: 'completed', created_at: '2026-07-01T00:00:00.000Z', thanked_at: null },
          {
            status: 'completed',
            created_at: '2026-07-01T00:00:00.000Z',
            thanked_at: '2026-07-02T00:00:00.000Z',
          },
          { status: 'completed', created_at: '2026-01-01T00:00:00.000Z', thanked_at: null },
        ],
        asOf,
      ),
    ).toBe(1);
  });
});

describe('buildReportingReadiness', () => {
  it('returns zeros and incompleteness for empty org', () => {
    const r = buildReportingReadiness({ asOf });
    expect(r.uncodedExpenseCount).toBe(0);
    expect(r.grantsNeedingAttentionCount).toBe(0);
    expect(r.unthankedGiftCount).toBe(0);
    expect(reportingReadinessTotal(r)).toBe(0);
    expect(r.incompleteness.length).toBeGreaterThan(0);
    expect(r.deepLinks.spending).toBe('spending');
  });

  it('aggregates mixed fixtures (UI/Phil parity fixture)', () => {
    const r = buildReportingReadiness({
      asOf,
      transactions: [
        { transaction_type: 'expense', program_id: null, category: null },
        { transaction_type: 'expense', program_id: 'p1', category: 'food' },
      ],
      grants: [{ status: 'awarded', program_id: null }],
      gifts: [
        { status: 'completed', created_at: '2026-07-05T00:00:00.000Z', thanked_at: null },
        { status: 'completed', created_at: '2026-07-05T00:00:00.000Z', thanked_at: null },
      ],
    });
    expect(r.uncodedExpenseCount).toBe(1);
    expect(r.grantsNeedingAttentionCount).toBe(1);
    expect(r.unthankedGiftCount).toBe(2);
    expect(reportingReadinessTotal(r)).toBe(4);
  });
});
