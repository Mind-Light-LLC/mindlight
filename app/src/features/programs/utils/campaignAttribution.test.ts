import { describe, expect, it } from 'vitest';
import { groupUnattributedLabels, readDerivedTotals } from './campaignAttribution';

/**
 * The whole point of these two functions is that a derived zero is TRUE and must
 * be explainable. Tests are written against the real prod shape found on
 * 2026-08-04: campaigns with stored totals and no gifts, and $120,100 of gifts
 * labelled with names that have no campaign row.
 */

describe('readDerivedTotals', () => {
  it('a campaign with no attributed gifts is a true zero, not a missing value', () => {
    const t = readDerivedTotals({
      campaign_id: 'c1',
      raised_derived: 0,
      gifts_count: 0,
      donor_count_derived: 0,
      average_gift: null,
    });
    expect(t.raisedDerived).toBe(0);
    expect(t.giftsCount).toBe(0);
    // Null, not 0: printing "$0 average gift" for a campaign nobody gave to is
    // a statement about generosity rather than about attribution.
    expect(t.averageGift).toBeNull();
  });

  it('reads real derived figures', () => {
    const t = readDerivedTotals({
      raised_derived: 45825,
      gifts_count: 47,
      donor_count_derived: 41,
      average_gift: 975,
    });
    expect(t).toEqual({
      raisedDerived: 45825,
      giftsCount: 47,
      donorCount: 41,
      averageGift: 975,
    });
  });

  it('a missing row is zero rather than a throw', () => {
    expect(readDerivedTotals(null).raisedDerived).toBe(0);
    expect(readDerivedTotals(undefined).giftsCount).toBe(0);
  });

  it('numeric strings from PostgREST are coerced, not NaN', () => {
    const t = readDerivedTotals({
      raised_derived: '1234.50',
      gifts_count: '3',
      average_gift: '411.5',
    });
    expect(t.raisedDerived).toBeCloseTo(1234.5);
    expect(t.giftsCount).toBe(3);
    expect(t.averageGift).toBeCloseTo(411.5);
  });

  it('suppresses an average when the gift count is zero even if the view sent one', () => {
    const t = readDerivedTotals({ gifts_count: 0, average_gift: 500 });
    expect(t.averageGift).toBeNull();
  });
});

describe('groupUnattributedLabels', () => {
  it('groups the real prod shape, largest pool first', () => {
    const gap = groupUnattributedLabels([
      { campaign: 'Year-end appeal', amount: 900 },
      { campaign: 'Fall Benefit', amount: 300 },
      { campaign: 'Year-end appeal', amount: 100 },
    ]);
    expect(gap.labels.map((l) => l.label)).toEqual(['Year-end appeal', 'Fall Benefit']);
    expect(gap.labels[0]).toEqual({ label: 'Year-end appeal', gifts: 2, total: 1000 });
    expect(gap.totalUnattributed).toBe(1300);
    expect(gap.giftsUnattributed).toBe(3);
  });

  it('collapses case and whitespace into one pool', () => {
    const gap = groupUnattributedLabels([
      { campaign: 'Sustainer program', amount: 10 },
      { campaign: '  sustainer PROGRAM ', amount: 15 },
    ]);
    expect(gap.labels).toHaveLength(1);
    expect(gap.labels[0].gifts).toBe(2);
    expect(gap.labels[0].total).toBe(25);
  });

  it('keeps the spelling the organisation actually typed', () => {
    // They will recognise their own casing when deciding whether to create it.
    const gap = groupUnattributedLabels([
      { campaign: 'Every Block Greener', amount: 1 },
      { campaign: 'every block greener', amount: 1 },
    ]);
    expect(gap.labels[0].label).toBe('Every Block Greener');
  });

  it('ignores blank and non-string labels rather than making an empty pool', () => {
    const gap = groupUnattributedLabels([
      { campaign: '', amount: 50 },
      { campaign: '   ', amount: 50 },
      { campaign: null, amount: 50 },
      { campaign: 7, amount: 50 },
      { campaign: 'Real', amount: 5 },
    ]);
    expect(gap.labels).toHaveLength(1);
    expect(gap.labels[0].label).toBe('Real');
    expect(gap.totalUnattributed).toBe(5);
  });

  it('an empty input is an empty gap, not a throw', () => {
    const gap = groupUnattributedLabels([]);
    expect(gap.labels).toEqual([]);
    expect(gap.totalUnattributed).toBe(0);
    expect(gap.giftsUnattributed).toBe(0);
  });

  it('survives a non-numeric amount', () => {
    const gap = groupUnattributedLabels([
      { campaign: 'A', amount: 'abc' },
      { campaign: 'A', amount: 25 },
    ]);
    expect(gap.labels[0].total).toBe(25);
    expect(gap.labels[0].gifts).toBe(2);
  });
});
