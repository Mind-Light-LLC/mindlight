import { describe, expect, it } from 'vitest';
import {
  FALLBACK_STATUS_LABEL,
  completedTotal,
  donationStatusLabel,
  formatUsd,
  isReceiptEligible,
} from './giving';

describe('donationStatusLabel', () => {
  it.each([
    ['completed', 'Completed'],
    ['pending', 'Pending'],
    ['refunded', 'Refunded'],
    ['partially_refunded', 'Partially refunded'],
    ['disputed', 'Disputed'],
    ['failed', 'Failed'],
  ])('maps %s to %s', (status, label) => {
    expect(donationStatusLabel(status)).toBe(label);
  });

  it('falls back safely on null and unknown statuses', () => {
    expect(donationStatusLabel(null)).toBe(FALLBACK_STATUS_LABEL);
    expect(donationStatusLabel('something_new')).toBe(FALLBACK_STATUS_LABEL);
    expect(donationStatusLabel('')).toBe(FALLBACK_STATUS_LABEL);
    // Object prototype keys never leak through as labels.
    expect(donationStatusLabel('toString')).toBe(FALLBACK_STATUS_LABEL);
  });
});

describe('isReceiptEligible', () => {
  it.each([
    ['completed', true],
    ['pending', false],
    ['refunded', false],
    ['partially_refunded', false],
    ['disputed', false],
    ['failed', false],
    [null, false],
  ])('status %s eligibility is %s', (status, eligible) => {
    expect(isReceiptEligible({ status })).toBe(eligible);
  });
});

describe('completedTotal', () => {
  it('sums completed rows only over a mixed-status fixture', () => {
    const rows = [
      { status: 'completed', amount: 25 },
      { status: 'pending', amount: 100 },
      { status: 'refunded', amount: 40 },
      { status: 'completed', amount: 10.5 },
      { status: 'disputed', amount: 75 },
      { status: null, amount: 33 },
    ];
    expect(completedTotal(rows)).toBe(35.5);
  });

  it('returns 0 on empty input and ignores non-numeric amounts', () => {
    expect(completedTotal([])).toBe(0);
    expect(
      completedTotal([
        { status: 'completed', amount: Number.NaN },
        { status: 'completed', amount: 5 },
      ]),
    ).toBe(5);
  });
});

describe('formatUsd', () => {
  it('formats USD amounts', () => {
    expect(formatUsd(25)).toBe('$25.00');
    expect(formatUsd(1234.5)).toBe('$1,234.50');
  });

  it('renders $0.00 for non-finite input', () => {
    expect(formatUsd(Number.NaN)).toBe('$0.00');
    expect(formatUsd(Number.POSITIVE_INFINITY)).toBe('$0.00');
  });
});
