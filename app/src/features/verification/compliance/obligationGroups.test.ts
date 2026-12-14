import { describe, expect, it } from 'vitest';

import type { ComplianceDomain, Obligation, ObligationStatus } from '@mindlight/compliance';
import { defaultOpenDomains, groupObligations } from './obligationGroups';

const ob = (
  id: string,
  domain: ComplianceDomain,
  status: ObligationStatus = 'met',
): Obligation => ({
  id,
  domain,
  title: id,
  status,
  severity: null,
  finding: id,
  authority: { citation: 'x', requirement: 'y', url: null },
  evidence: [],
  remedy: null,
  dueAt: null,
});

describe('groupObligations', () => {
  it('orders domains with filing first, because a missed return ends the org', () => {
    const groups = groupObligations([
      ob('g', 'governance'),
      ob('r', 'restricted-funds'),
      ob('f', 'filing'),
    ]);
    expect(groups.map((x) => x.domain)).toEqual(['filing', 'restricted-funds', 'governance']);
  });

  it('drops domains with nothing in them rather than rendering empty headings', () => {
    expect(groupObligations([ob('f', 'filing')]).map((g) => g.domain)).toEqual(['filing']);
  });

  it('tallies each group worst first and drops zeroes', () => {
    const [group] = groupObligations([
      ob('a', 'filing', 'met'),
      ob('b', 'filing', 'unmet'),
      ob('c', 'filing', 'unknown'),
      ob('d', 'filing', 'unknown'),
    ]);
    expect(group.counts).toEqual([
      { status: 'unmet', count: 1 },
      { status: 'unknown', count: 2 },
      { status: 'met', count: 1 },
    ]);
  });

  it('preserves the order summarize already put obligations in', () => {
    const groups = groupObligations([ob('first', 'filing'), ob('second', 'filing')]);
    expect(groups[0].obligations.map((o) => o.id)).toEqual(['first', 'second']);
  });

  it('marks a group as needing attention for unmet or at risk, and not for unknown', () => {
    expect(groupObligations([ob('a', 'filing', 'unmet')])[0].needsAttention).toBe(true);
    expect(groupObligations([ob('a', 'filing', 'at_risk')])[0].needsAttention).toBe(true);
    expect(groupObligations([ob('a', 'filing', 'unknown')])[0].needsAttention).toBe(false);
    expect(groupObligations([ob('a', 'filing', 'met')])[0].needsAttention).toBe(false);
  });
});

describe('defaultOpenDomains', () => {
  it('opens what needs attention and leaves the rest shut', () => {
    const groups = groupObligations([
      ob('f', 'filing', 'unmet'),
      ob('g', 'governance', 'met'),
      ob('r', 'restricted-funds', 'unknown'),
    ]);
    expect([...defaultOpenDomains(groups)]).toEqual(['filing']);
  });

  /** Never a column of shut doors with no sign the panel did any work. */
  it('opens the first group when nothing needs attention', () => {
    const groups = groupObligations([ob('f', 'filing', 'met'), ob('g', 'governance', 'unknown')]);
    expect([...defaultOpenDomains(groups)]).toEqual(['filing']);
  });

  it('opens nothing when there is nothing', () => {
    expect(defaultOpenDomains([]).size).toBe(0);
  });
});
