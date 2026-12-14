import { describe, expect, it } from 'vitest';

import { orderObligations, summarize } from './posture.ts';
import { AUTHORITIES } from './authorities.ts';
import type { FindingSeverity, Obligation, ObligationStatus } from './types.ts';

const AT = new Date('2026-09-07T12:00:00Z');

const ob = (
  id: string,
  status: ObligationStatus,
  severity: FindingSeverity | null = null,
): Obligation => ({
  id,
  domain: 'filing',
  title: id,
  status,
  severity,
  finding: id,
  authority: AUTHORITIES.annualReturn,
  evidence: [],
  remedy: null,
  dueAt: null,
});

describe('orderObligations', () => {
  it('puts what is broken first, then what is coming, then what nobody answered', () => {
    const ordered = orderObligations([
      ob('d', 'met'),
      ob('c', 'unknown'),
      ob('b', 'at_risk', 'low'),
      ob('a', 'unmet', 'high'),
      ob('e', 'not_applicable'),
    ]);
    expect(ordered.map((o) => o.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('sorts worse severity above milder inside the same status', () => {
    const ordered = orderObligations([
      ob('mild', 'unmet', 'low'),
      ob('worst', 'unmet', 'critical'),
      ob('middle', 'unmet', 'high'),
    ]);
    expect(ordered.map((o) => o.id)).toEqual(['worst', 'middle', 'mild']);
  });

  /** A re-evaluation must not reshuffle a list somebody is mid-way through reading. */
  it('is stable for ties and leaves the input untouched', () => {
    const input = [ob('b', 'unmet', 'high'), ob('a', 'unmet', 'high')];
    expect(orderObligations(input).map((o) => o.id)).toEqual(['a', 'b']);
    expect(input.map((o) => o.id)).toEqual(['b', 'a']);
  });
});

describe('summarize', () => {
  it('counts every status', () => {
    const p = summarize([ob('a', 'unmet', 'high'), ob('b', 'met'), ob('c', 'unknown')], AT);
    expect(p.counts).toEqual({ unmet: 1, at_risk: 0, unknown: 1, met: 1, not_applicable: 0 });
  });

  it('reports the worst unmet severity as the headline', () => {
    const p = summarize([ob('a', 'unmet', 'medium'), ob('b', 'unmet', 'critical')], AT);
    expect(p.headlineSeverity).toBe('critical');
  });

  /** An at-risk obligation is not a failure, so it must not drive the headline. */
  it('has no headline severity when nothing is unmet', () => {
    expect(
      summarize([ob('a', 'at_risk', 'critical'), ob('b', 'met')], AT).headlineSeverity,
    ).toBeNull();
  });

  it('treats unknown as unjudged, never as covered', () => {
    const p = summarize([ob('a', 'met'), ob('b', 'unknown'), ob('c', 'unmet', 'low')], AT);
    expect(p.coverage).toEqual({ judged: 2, total: 3, ratio: 2 / 3 });
  });

  /**
   * A rule that does not bind this organization is not a gap in our reading of
   * it. Counting it would make a small organization look less understood for
   * the sole reason that fewer rules apply to it.
   */
  it('keeps not_applicable out of the coverage denominator', () => {
    const p = summarize([ob('a', 'met'), ob('b', 'not_applicable')], AT);
    expect(p.coverage).toEqual({ judged: 1, total: 1, ratio: 1 });
  });

  it('does not divide by zero on an empty rule set', () => {
    const p = summarize([], AT);
    expect(p.coverage).toEqual({ judged: 0, total: 0, ratio: 0 });
    expect(p.headlineSeverity).toBeNull();
  });

  it('stamps when it ran', () => {
    expect(summarize([], AT).evaluatedAt).toBe('2026-09-07T12:00:00.000Z');
  });
});
