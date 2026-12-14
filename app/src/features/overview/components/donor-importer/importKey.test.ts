import { describe, expect, it } from 'vitest';

import { assignImportKeys, canonicalGiftForm } from './importKey';

const gift = (over: Partial<Parameters<typeof canonicalGiftForm>[0]> = {}) => ({
  donor_name: 'Ada Lovelace',
  donor_email: 'ada@example.org',
  amount: 50,
  created_at: '2026-03-04T10:00:00.000Z',
  campaign: 'Spring Appeal',
  ...over,
});

describe('assignImportKeys', () => {
  it('gives the same file the same keys on a re-import', () => {
    const rows = [gift(), gift({ amount: 120, donor_email: 'grace@example.org' })];
    expect(assignImportKeys(rows)).toEqual(assignImportKeys(rows));
  });

  it('is independent of row order, so a re-export that sorts differently still dedups', () => {
    const a = gift();
    const b = gift({ amount: 120, donor_email: 'grace@example.org' });
    expect(assignImportKeys([a, b]).sort()).toEqual(assignImportKeys([b, a]).sort());
  });

  it('keeps two identical same-day gifts distinct instead of collapsing them', () => {
    const [first, second] = assignImportKeys([gift(), gift()]);
    expect(first).not.toEqual(second);
  });

  it('still collapses those two on a re-import rather than growing to four', () => {
    const rows = [gift(), gift()];
    const first = assignImportKeys(rows);
    const second = assignImportKeys(rows);
    expect(new Set([...first, ...second]).size).toBe(2);
  });

  it('separates gifts that differ only in amount', () => {
    const [a, b] = assignImportKeys([gift(), gift({ amount: 51 })]);
    expect(a).not.toEqual(b);
  });

  it('separates gifts that differ only in date', () => {
    const [a, b] = assignImportKeys([gift(), gift({ created_at: '2026-03-05T10:00:00.000Z' })]);
    expect(a).not.toEqual(b);
  });

  it('matches the same gift re-exported with a different time of day', () => {
    const [before] = assignImportKeys([gift()]);
    const [after] = assignImportKeys([gift({ created_at: '2026-03-04T23:59:00.000Z' })]);
    expect(before).toEqual(after);
  });

  it('matches the same gift re-exported with different case and padding', () => {
    const [before] = assignImportKeys([gift()]);
    const [after] = assignImportKeys([
      gift({ donor_email: '  ADA@Example.org ', donor_name: 'ada lovelace' }),
    ]);
    expect(before).toEqual(after);
  });

  it('prefers a gift id from the export when the org mapped one', () => {
    const [key] = assignImportKeys([gift({ source_gift_id: 'LGL-8812' })]);
    expect(key).toBe('gift:LGL-8812');
  });

  it('keeps a mapped gift id stable when the gift is edited and re-exported', () => {
    const [before] = assignImportKeys([gift({ source_gift_id: 'LGL-8812' })]);
    const [after] = assignImportKeys([gift({ source_gift_id: 'LGL-8812', amount: 75 })]);
    expect(before).toEqual(after);
  });

  it('never lets a field value impersonate a delimiter', () => {
    const [a, b] = assignImportKeys([
      gift({ donor_email: 'a', donor_name: 'b|c' }),
      gift({ donor_email: 'a|b', donor_name: 'c' }),
    ]);
    expect(a).not.toEqual(b);
  });

  it('handles an empty file', () => {
    expect(assignImportKeys([])).toEqual([]);
  });
});
