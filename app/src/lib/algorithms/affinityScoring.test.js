import { describe, expect, it } from 'vitest';
import { scoreDonor } from './affinityScoring';

/** A donor with no giving history, which is what an un-imported roster looks like. */
const donor = (id, totalGiven = 0) => ({
  id,
  name: id,
  totalGiven,
  giftCount: totalGiven > 0 ? 1 : 0,
  firstGift: null,
  lastGift: null,
});

describe('scoreDonor monetary percentile', () => {
  it('gives every donor the same score when nobody has given anything', () => {
    // All Peoples imported 4,168 contacts with no giving history. Every donor
    // sat at $0, but the percentile came from position in a sorted array, so
    // the list's own ordering produced a spread of scores and tier badges.
    const roster = ['abbott', 'baker', 'meza', 'young'].map((id) => donor(id));
    const scores = roster.map((d) => scoreDonor(d, roster).score);

    expect(new Set(scores).size).toBe(1);
  });

  it('does not let list order change a donor score', () => {
    const roster = ['abbott', 'baker', 'meza', 'young'].map((id) => donor(id));
    const first = scoreDonor(roster[0], roster).score;
    const last = scoreDonor(roster[3], roster).score;

    expect(first).toBe(last);
  });

  it('ties donors who gave the same amount, wherever they sit in the list', () => {
    const roster = [donor('a', 500), donor('b', 100), donor('c', 500), donor('d', 100)];

    expect(scoreDonor(roster[0], roster).score).toBe(scoreDonor(roster[2], roster).score);
    expect(scoreDonor(roster[1], roster).score).toBe(scoreDonor(roster[3], roster).score);
  });

  it('still ranks a bigger giver above a smaller one', () => {
    const roster = [donor('small', 50), donor('big', 5000)];

    expect(scoreDonor(roster[1], roster).score).toBeGreaterThan(
      scoreDonor(roster[0], roster).score,
    );
  });
});
