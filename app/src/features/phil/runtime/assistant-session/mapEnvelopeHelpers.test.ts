import { describe, expect, it } from 'vitest';
import { mapPhilCitationsToSourceCitations } from './mapEnvelopeHelpers';
import type { PhilCitation } from '../../../../types/philEnvelope';

/**
 * Every one of the 15 envelope citation kinds must render a real provenance
 * label. Six workspace-data kinds (financial / donation / event / campaign /
 * team / nonprofit) previously fell through to the generic "Source" pill,
 * hiding what the model cited. This pins that they are named now, and that the
 * label is never the bare fallback for a known kind.
 */
describe('mapPhilCitationsToSourceCitations labels', () => {
  const cases: Array<[PhilCitation, string]> = [
    [{ kind: 'ledger', table: 'mission_ledger', rowId: 'r1' }, 'Organization mission'],
    [{ kind: 'program', programId: 'p1' }, 'Program'],
    [{ kind: 'outcome', outcomeId: 'o1' }, 'Program outcome'],
    [{ kind: 'opportunity', opportunityId: 'op1' }, 'Grant opportunity'],
    [{ kind: 'chunk', chunkId: 'c1' }, 'Knowledge source'],
    [{ kind: 'foundation', foundationId: 'f1' }, 'Foundation 990-PF'],
    [{ kind: 'user', messageId: 'm1' }, 'You said'],
    [{ kind: 'sector', chunkId: 's1' }, 'Sector guidance'],
    [{ kind: 'web', sourceId: 'w1' }, 'Web source'],
    // The six formerly-generic kinds:
    [{ kind: 'financial', transactionId: 't1' }, 'Financial record'],
    [{ kind: 'donation', donationId: 'd1' }, 'Donation'],
    [{ kind: 'event', eventId: 'e1' }, 'Event'],
    [{ kind: 'campaign', campaignId: 'cm1' }, 'Campaign'],
    [{ kind: 'team', memberId: 'tm1' }, 'Team member'],
    [{ kind: 'nonprofit', nonprofitId: 'np1' }, 'Organization profile'],
  ];

  it.each(cases)('labels %o distinctly', (citation, expected) => {
    const [mapped] = mapPhilCitationsToSourceCitations([citation]);
    expect(mapped.label).toBe(expected);
    expect(mapped.label).not.toBe('Source');
  });

  it('gives every citation a stable non-empty id', () => {
    const mapped = mapPhilCitationsToSourceCitations(cases.map(([c]) => c));
    expect(mapped).toHaveLength(cases.length);
    expect(new Set(mapped.map((m) => m.citationId)).size).toBe(cases.length);
  });
});
