import { describe, it, expect } from 'vitest';
import {
  householdCreditNotes,
  householdSummaryLine,
  householdTotalLabel,
  memberSummaryLine,
  recordedAmount,
  softCreditLine,
} from './householdCopy';
import type { HouseholdRollup } from './householdModel';

const rollup = (over: Partial<HouseholdRollup> = {}): HouseholdRollup => ({
  id: 'h1',
  name: 'The Alvarez Family',
  primaryDonorKey: 'a',
  members: [],
  memberCount: 2,
  recordedTotal: 400,
  recordedGiftCount: 3,
  lastGiftAt: '2026-03-01T00:00:00.000Z',
  softCreditedTotal: 0,
  softCreditCount: 0,
  alreadyCountedCreditCount: 0,
  unknownAmountCreditCount: 0,
  ...over,
});

describe('householdSummaryLine', () => {
  it('reads as one line of plain facts', () => {
    expect(householdSummaryLine(rollup())).toBe(
      `2 people · 3 recorded gifts · last gift ${new Date('2026-03-01T00:00:00.000Z').toLocaleDateString()}`,
    );
  });

  it('says "no recorded gifts" instead of showing a zero as activity', () => {
    const line = householdSummaryLine(rollup({ recordedGiftCount: 0, lastGiftAt: null }));
    expect(line).toBe('2 people · no recorded gifts');
  });

  it('flags that soft credits are separate whenever any exist', () => {
    const line = householdSummaryLine(rollup({ softCreditCount: 1, softCreditedTotal: 500 }));
    expect(line).toContain('soft credits tracked separately');
  });

  it('uses singular words for one person and one gift', () => {
    const line = householdSummaryLine(
      rollup({ memberCount: 1, recordedGiftCount: 1, lastGiftAt: null }),
    );
    expect(line).toBe('1 person · 1 recorded gift');
  });
});

describe('householdTotalLabel', () => {
  it('narrows the label only when a soft credit could be confused for income', () => {
    expect(householdTotalLabel(rollup())).toBe('Recorded gifts');
    expect(householdTotalLabel(rollup({ softCreditCount: 2 }))).toBe('Recorded gifts only');
  });
});

describe('householdCreditNotes', () => {
  it('stays silent when there is nothing to explain', () => {
    expect(householdCreditNotes(rollup())).toEqual([]);
  });

  it('states that attribution is not income and shows the combined figure', () => {
    const notes = householdCreditNotes(rollup({ softCreditCount: 1, softCreditedTotal: 5000 }));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('$5,000 is soft credited');
    expect(notes[0]).toContain('attribution, not income');
    expect(notes[0]).toContain('$5,400');
  });

  it('explains a suppressed credit rather than hiding it', () => {
    const notes = householdCreditNotes(
      rollup({ softCreditCount: 1, alreadyCountedCreditCount: 1 }),
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('already records that gift');
    expect(notes[0]).toContain('counted once');
  });

  it('admits when a credit cannot be valued instead of guessing an amount', () => {
    const notes = householdCreditNotes(rollup({ softCreditCount: 1, unknownAmountCreditCount: 1 }));
    expect(notes[0]).toContain('could not be valued');
  });
});

describe('memberSummaryLine', () => {
  it('says a member has no recorded gifts rather than showing $0', () => {
    expect(memberSummaryLine(null)).toBe('No recorded gifts');
    expect(memberSummaryLine({ totalGiven: 0, giftCount: 0, lastGift: null })).toBe(
      'No recorded gifts',
    );
  });

  it('reports lifetime and count for a giving member', () => {
    expect(memberSummaryLine({ totalGiven: 300, giftCount: 2, lastGift: null })).toBe(
      '$300 lifetime · 2 gifts',
    );
  });
});

describe('recordedAmount', () => {
  it('returns null rather than "$0" when nothing was recorded', () => {
    // The prod case: a crm_contacts row whose total_given has never been set.
    expect(recordedAmount(0, 0)).toBeNull();
  });

  it('still shows a real zero total when gifts genuinely exist', () => {
    // A refunded or written-off gift is a recorded gift, so it keeps a figure.
    expect(recordedAmount(0, 1)).toBe('$0');
  });

  it('formats a normal total', () => {
    expect(recordedAmount(5400, 3)).toBe('$5,400');
  });
});

describe('softCreditLine', () => {
  it('distinguishes a partial credit from a whole-gift credit', () => {
    expect(softCreditLine({ amount: 250, credit_reason: 'solicited' }, 1000)).toBe(
      '$250 credited · Solicited the gift',
    );
    expect(softCreditLine({ amount: null, credit_reason: 'matching_gift' }, 1000)).toBe(
      'Whole gift credited ($1,000) · Matching gift',
    );
  });

  it('omits an amount it cannot prove instead of printing zero', () => {
    expect(softCreditLine({ amount: null, credit_reason: 'other' }, null)).toBe(
      'Whole gift credited · Other',
    );
  });
});
