/**
 * Today's "Say thank you" rule: a recent giver is listed while at least one of their
 * gifts is not yet thanked in Mind Light, and never once every gift is.
 */
import { describe, expect, it } from 'vitest';
import { openThankYous } from './openThankYous';

interface Giver {
  id: string;
  donationIds?: unknown[];
}

const giver = (id: string, donationIds?: unknown[]): Giver => ({ id, donationIds });
const ids = (list: Giver[]) => list.map((item) => item.id);

const THANKED = '2026-11-02T10:00:00Z';

describe('openThankYous', () => {
  it('leaves off a giver whose gifts are all thanked in Mind Light', () => {
    const rows = [
      { id: 'g1', thanked_at: THANKED },
      { id: 'g2', thanked_at: THANKED },
      { id: 'g3' },
    ];
    expect(ids(openThankYous([giver('ada', ['g1', 'g2']), giver('ben', ['g3'])], rows))).toEqual([
      'ben',
    ]);
  });

  it('keeps a giver with one gift not yet thanked, whatever the rest', () => {
    const rows = [
      { id: 'g1', thanked_at: THANKED },
      { id: 'g2', thanked_at: null },
      { id: 'g3', thanked_at: '' },
    ];
    expect(ids(openThankYous([giver('ada', ['g1', 'g2'])], rows))).toEqual(['ada']);
    expect(ids(openThankYous([giver('cy', ['g3', 'g1'])], rows))).toEqual(['cy']);
  });

  it('lists nobody once every gift on record is thanked, never every recent giver', () => {
    const rows = [
      { id: 'g1', thanked_at: THANKED },
      { id: 'g2', thanked_at: THANKED },
    ];
    expect(openThankYous([giver('ada', ['g1']), giver('ben', ['g2'])], rows)).toEqual([]);
    expect(openThankYous([giver('ada', ['g1'])], [])).toEqual([]);
  });

  it('keeps the givers it is handed, in their order', () => {
    const ada = giver('ada', ['g1']);
    const ben = giver('ben', ['g2']);
    const cy = giver('cy', ['g3']);
    const kept = openThankYous([cy, ada, ben], [{ id: 'g1' }, { id: 'g3' }]);
    expect(kept).toEqual([cy, ada]);
    expect(kept[0]).toBe(cy);
  });

  it('counts only gifts it holds a row for', () => {
    // A contact with no gift rows, or with an id no row carries, has nothing to thank here.
    const rows = [{ id: 'g1' }];
    expect(openThankYous([giver('cy', []), giver('dee', ['g9']), giver('eve')], rows)).toEqual([]);
  });

  it('matches ids as text and passes over rows it cannot read', () => {
    const rows = [null, undefined, 'g5', 7, { thanked_at: null }, { id: 8 }, { id: 'g6' }];
    const givers = [
      giver('ada', ['8']),
      giver('ben', ['g6']),
      giver('cy', [undefined]),
      giver('dee', ['g5', '7', 'undefined']),
    ];
    expect(ids(openThankYous(givers, rows))).toEqual(['ada', 'ben']);
  });
});
