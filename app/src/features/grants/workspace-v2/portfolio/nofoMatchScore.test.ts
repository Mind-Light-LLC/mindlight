/**
 * The scoring rules that keep this number honest. Two of these are the reason
 * the module exists at all: an undecidable criterion must not move the fraction,
 * and a blocker must not be averaged away.
 */

import { describe, it, expect } from 'vitest';
import { scoreNofoMatch, verdictHeadline, verdictDetail } from './nofoMatchScore';

const pass = { status: 'pass' as const };
const fail = { status: 'fail' as const };
const open = { status: 'needs_review' as const };

describe('scoreNofoMatch', () => {
  it('excludes undecidable criteria from the denominator', () => {
    // 2 of 2 DECIDED, not 2 of 5. Counting the unknowns as failures would
    // punish the org for a gap in our data.
    const score = scoreNofoMatch([pass, pass, open, open, open]);
    expect(score.pct).toBe(100);
    expect(score.decided).toBe(2);
    expect(score.needsReview).toBe(3);
  });

  it('never lets a high percentage outrank a blocker', () => {
    // 9 of 10 met is 90%, and the org still cannot apply. Leading with the
    // percentage here would send someone to write an application they are
    // disqualified from submitting.
    const score = scoreNofoMatch([...Array(9).fill(pass), fail]);
    expect(score.pct).toBe(90);
    expect(score.verdict).toBe('blocked');
    expect(verdictHeadline(score)).toMatch(/rules you out/i);
  });

  it('returns null, not zero, when nothing could be decided', () => {
    // Zero would claim we checked and found nothing matching.
    const score = scoreNofoMatch([open, open]);
    expect(score.pct).toBeNull();
    expect(score.verdict).toBe('unknown');
  });

  it('is only fully eligible when nothing is left open', () => {
    expect(scoreNofoMatch([pass, pass]).verdict).toBe('eligible');
    expect(scoreNofoMatch([pass, open]).verdict).toBe('needs_review');
  });

  it('always states the denominator alongside the count', () => {
    const detail = verdictDetail(scoreNofoMatch([pass, pass, open]));
    expect(detail).toContain('2 of 2');
    expect(detail).toMatch(/1 more needs a person/);
  });

  it('handles an empty decision set without dividing by zero', () => {
    const score = scoreNofoMatch([]);
    expect(score.pct).toBeNull();
    expect(score.verdict).toBe('unknown');
    expect(verdictDetail(score)).toMatch(/Nothing in this notice could be checked/i);
  });
});
