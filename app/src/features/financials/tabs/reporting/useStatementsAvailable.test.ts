import { describe, expect, it } from 'vitest';
import { statementsSegmentVisible } from './useStatementsAvailable';

/**
 * The gate that keeps Statements from being a door into an empty room.
 *
 * `trial_balance_lines` and `chart_of_accounts` hold zero rows for every one of
 * the 629 live organisations, so an always-visible segment would promise a
 * balance sheet nobody can produce.
 *
 * The read-failed case is the one worth pinning. `@api` returns `{ data, error }`
 * and never throws, so a broken query looks exactly like an empty table unless
 * `error` is checked. Treating a failed read as "no statements" would tell an
 * org its books are empty because our query fell over, which is the same class
 * of lie the finance surfaces work hardest to avoid.
 */

describe('statementsSegmentVisible', () => {
  it('offers the segment when a trial balance backs it', () => {
    expect(statementsSegmentVisible('available')).toBe(true);
  });

  it('hides it when the org genuinely has no trial balance', () => {
    expect(statementsSegmentVisible('no-data')).toBe(false);
  });

  it('offers it when the read FAILED, so the tab can say so itself', () => {
    // Hiding here would report a broken query as an empty ledger.
    expect(statementsSegmentVisible('read-failed')).toBe(true);
  });

  it('hides it while still checking, rather than flashing a pill', () => {
    expect(statementsSegmentVisible('checking')).toBe(false);
  });
});
