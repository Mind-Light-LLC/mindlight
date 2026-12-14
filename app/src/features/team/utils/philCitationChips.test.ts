import { describe, it, expect } from 'vitest';
import type { PhilV3Citation } from '@/types/philV3Envelope';
import { philCitationsToChips } from './philCitationChips';

describe('philCitationsToChips', () => {
  it('maps navigable citation kinds to entity chips', () => {
    const citations: PhilV3Citation[] = [
      { kind: 'program', programId: 'p1' },
      { kind: 'opportunity', opportunityId: 'g1' },
      { kind: 'donation', donationId: 'd1' },
      { kind: 'campaign', campaignId: 'c1' },
      { kind: 'team', memberId: 'm1' },
    ];
    const chips = philCitationsToChips(citations);
    expect(chips.map((c) => c.kind)).toEqual([
      'program',
      'grant',
      'donation',
      'campaign',
      'member',
    ]);
    expect(chips[0].id).toBe('p1');
    expect(chips[1].id).toBe('g1'); // opportunity -> grant
  });

  it('omits non-navigable kinds (chunk, sector, ledger, outcome, financial)', () => {
    const citations: PhilV3Citation[] = [
      { kind: 'chunk', chunkId: 'x', score: 0.9 },
      { kind: 'sector', chunkId: 'y', score: 0.8 },
      { kind: 'ledger', table: 'nonprofit_mission', rowId: 'r1' },
      { kind: 'outcome', outcomeId: 'o1' },
      { kind: 'financial', transactionId: 't1' },
    ];
    expect(philCitationsToChips(citations)).toEqual([]);
  });

  it('dedupes by kind+id and caps at five', () => {
    const dupes: PhilV3Citation[] = [
      { kind: 'program', programId: 'p1' },
      { kind: 'program', programId: 'p1' },
    ];
    expect(philCitationsToChips(dupes)).toHaveLength(1);

    const many: PhilV3Citation[] = Array.from({ length: 8 }, (_, i) => ({
      kind: 'donation',
      donationId: `d${i}`,
    }));
    expect(philCitationsToChips(many)).toHaveLength(5);
  });

  it('handles empty / undefined input', () => {
    expect(philCitationsToChips([])).toEqual([]);
    expect(philCitationsToChips(undefined)).toEqual([]);
  });
});
