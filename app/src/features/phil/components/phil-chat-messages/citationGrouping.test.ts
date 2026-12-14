import { describe, expect, it } from 'vitest';
import { aggregateReadLabel, citationArea, groupCitationsByKind } from './citationGrouping';
import type { PhilSourceCitation } from '../../runtime/assistant-session/mapEnvelopeHelpers';
import { accentForTab } from '../../shell/navigation';

const cite = (
  kind: string,
  label: string,
  id: string,
  extra: Record<string, unknown> = {},
): PhilSourceCitation =>
  ({
    citationId: id,
    label,
    sourceClass: 'verified_internal',
    raw: { kind, ...extra },
  }) as unknown as PhilSourceCitation;

describe('groupCitationsByKind', () => {
  it('returns nothing for an empty or absent set', () => {
    expect(groupCitationsByKind([])).toEqual([]);
    expect(groupCitationsByKind(null)).toEqual([]);
    expect(groupCitationsByKind(undefined)).toEqual([]);
  });

  /**
   * The defect this whole helper exists for: a turn that read four programs
   * rendered four chips all reading "Program", all pointing at the same tab.
   */
  it('collapses repeats of one kind into a single counted chip', () => {
    const groups = groupCitationsByKind([
      cite('program', 'Program', 'c1', { programId: 'p1' }),
      cite('program', 'Program', 'c2', { programId: 'p2' }),
      cite('program', 'Program', 'c3', { programId: 'p3' }),
      cite('program', 'Program', 'c4', { programId: 'p4' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('4 programs');
    expect(groups[0].count).toBe(4);
    expect(groups[0].navTarget).toBe('programs');
  });

  it('leaves a single citation labelled exactly as before', () => {
    const groups = groupCitationsByKind([
      cite('opportunity', 'Grant opportunity', 'c1', { opportunityId: 'o1' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('Grant opportunity');
    expect(groups[0].count).toBe(1);
  });

  it('keeps distinct kinds apart, in first-appearance order', () => {
    const groups = groupCitationsByKind([
      cite('opportunity', 'Grant opportunity', 'c1', { opportunityId: 'o1' }),
      cite('program', 'Program', 'c2', { programId: 'p1' }),
      cite('program', 'Program', 'c3', { programId: 'p2' }),
      cite('opportunity', 'Grant opportunity', 'c4', { opportunityId: 'o2' }),
    ]);
    expect(groups.map((g) => g.label)).toEqual(['2 grant opportunities', '2 programs']);
  });

  it('carries the first citation of a kind as the chip lead', () => {
    const groups = groupCitationsByKind([
      cite('program', 'Program', 'first', { programId: 'p1' }),
      cite('program', 'Program', 'second', { programId: 'p2' }),
    ]);
    expect(groups[0].lead.citationId).toBe('first');
  });

  it('keeps a kind with no dashboard tab, with a null target', () => {
    const groups = groupCitationsByKind([
      cite('chunk', 'Knowledge source', 'c1', { chunkId: 'k1', score: 0.9 }),
      cite('chunk', 'Knowledge source', 'c2', { chunkId: 'k2', score: 0.8 }),
    ]);
    expect(groups[0].label).toBe('2 knowledge sources');
    expect(groups[0].navTarget).toBeNull();
  });

  /**
   * Forward-compat: a kind added to the envelope but not yet to the plural map
   * must still count rather than silently reading as one citation.
   */
  it('still counts a kind that has no plural noun yet', () => {
    const groups = groupCitationsByKind([
      cite('unmapped_future_kind', 'Future source', 'c1'),
      cite('unmapped_future_kind', 'Future source', 'c2'),
    ]);
    expect(groups[0].label).toBe('2 Future source citations');
    expect(groups[0].count).toBe(2);
  });

  it('ignores a malformed citation with no kind rather than throwing', () => {
    const broken = {
      citationId: 'x',
      label: 'X',
      raw: undefined,
    } as unknown as PhilSourceCitation;
    const groups = groupCitationsByKind([broken, cite('program', 'Program', 'c1')]);
    expect(groups.map((g) => g.kind)).toEqual(['program']);
  });

  /**
   * The live defect (2026-11-13): a finance snapshot cited three transactions,
   * and the row read "Source", "Source", "Source". The payload carries ids, the
   * field and the window's first day, so the window is the best name it has.
   */
  it('names cited transactions by their window and colours them as Finances', () => {
    const tx = (id: string) =>
      cite('transaction', 'Source', id, {
        transactionId: id,
        field: 'amount',
        period: '2026-08-04',
      });
    const groups = groupCitationsByKind([tx('t1'), tx('t2'), tx('t3')]);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('3 transactions since Aug 4, 2026');
    expect(groups[0].area).toBe('financials');
    expect(groups[0].tone).toBe(accentForTab('financials'));
    expect(groupCitationsByKind([tx('t1')])[0].label).toBe('1 transaction since Aug 4, 2026');
  });

  it('gives the kinds that used to read "Source" a real noun, counted when repeated', () => {
    const groups = groupCitationsByKind([
      cite('fund', 'Source', 'f1', { fundId: 'f1' }),
      cite('budget', 'Source', 'b1', { budgetId: 'b1' }),
      cite('budget', 'Source', 'b2', { budgetId: 'b2' }),
      cite('assertion', 'Source', 'a1', { assertionId: 'a1' }),
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Fund', '2 budgets', 'Organization record']);
  });

  it('names an aggregate citation by the read its figures came from, one pill per read', () => {
    const groups = groupCitationsByKind([
      cite('aggregate', 'Source', 'g1', { read: 'get_giving_summary' }),
      cite('aggregate', 'Source', 'g2', { read: 'get_giving_summary' }),
      cite('aggregate', 'Source', 'g3', { read: 'list_recent_donations' }),
    ]);
    expect(groups.map((g) => [g.label, g.area])).toEqual([
      ['Giving summary', 'donors'],
      ['Recent donations', 'donors'],
    ]);
  });

  it('uses the record name the workspace has loaded, and keeps the kind when it has none', () => {
    const groups = groupCitationsByKind(
      [
        cite('program', 'Program', 'c1', { programId: 'p1' }),
        cite('program', 'Program', 'c2', { programId: 'p2' }),
        cite('program', 'Program', 'c3', { programId: 'p3' }),
      ],
      { program: { p1: 'Winter Coat Drive', p2: '  ' } },
    );
    expect(groups.map((g) => g.label)).toEqual(['Winter Coat Drive', '2 programs']);
  });

  it('keeps the amber warning dot on a weak match instead of an area colour', () => {
    const weak = {
      ...cite('donation', 'Donation', 'w1', { donationId: 'w1' }),
      sourceClass: 'grounded_fallback',
    } as unknown as PhilSourceCitation;
    const [group] = groupCitationsByKind([weak]);
    expect(group.area).toBe('donors');
    expect(group.tone).toBeNull();
  });
});

describe('aggregateReadLabel', () => {
  it('humanizes a read name, with the few that would read badly named by hand', () => {
    expect(aggregateReadLabel('list_grant_applications')).toBe('Grant applications');
    expect(aggregateReadLabel('get_burn_summary')).toBe('Monthly spending');
    expect(aggregateReadLabel('since_last_here')).toBe('Activity since your last visit');
    expect(aggregateReadLabel('us_fed_daf_substantiation')).toBe(
      'Federal rule: DAF substantiation',
    );
    expect(aggregateReadLabel('jurisdiction_pack:us-ca')).toBe('Rules where you operate');
  });
});

describe('citationArea', () => {
  it('places a read in the area its name belongs to, and a source outside it nowhere', () => {
    const read = (name: string) => ({ kind: 'aggregate', read: name }) as const;
    expect(citationArea(read('get_program_cost_snapshot'))).toBe('financials');
    expect(citationArea(read('list_program_campaigns'))).toBe('programs');
    expect(citationArea(read('list_unthanked_gifts'))).toBe('donors');
    expect(citationArea(read('us_fed_daf_substantiation'))).toBeNull();
    expect(citationArea({ kind: 'chunk', chunkId: 'k', score: 1 })).toBeNull();
    expect(citationArea({ kind: 'grant', grantId: 'g' })).toBe('grants');
  });
});
