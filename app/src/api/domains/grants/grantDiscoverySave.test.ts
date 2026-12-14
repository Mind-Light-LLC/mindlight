import { describe, expect, it, vi } from 'vitest';

vi.mock('../../client', () => ({ api: { supabase: {} } }));

import {
  buildDiscoveredGrantRow,
  deadlineIso,
  DISCOVERY_EXTRACT_KEY,
  saveDiscoveredGrantOpportunity,
  type DiscoveredGrantCard,
  type DiscoveredGrantRow,
} from './grantDiscoverySave';

/** The shape `find_grants_live` carries into message.blocks (grantDiscoveryLadderBlocks). */
const carriedCard: DiscoveredGrantCard = {
  id: 'grant-opportunity-a.example/apply',
  title: 'Funder A',
  data: {
    program: 'Family Housing Fund',
    fit: 'Strong',
    deadline: 'December 1, 2026',
    amount: '$25,000 to $50,000',
    matchRequired: 'Not stated',
    eligibility: 'nonprofit · Los Angeles County',
    whyMatch: 'Funder A funds family housing.',
    missing: 'response time',
    sourceUrl: 'https://a.example/apply',
    funderName: 'Funder A',
    amountMin: 25000,
    amountMax: 50000,
    awardsCount: 12,
    loiDeadline: 'November 3, 2026',
    fullProposalDeadline: 'January 15, 2027',
    focusAreas: ['housing', 'families'],
    eligibleApplicantTypes: ['nonprofit'],
    geographies: ['Los Angeles County'],
    indirectCostCap: 10,
    registrationNeeds: ['SAM.gov', 'UEI'],
    whyFit: 'Funds family housing in Los Angeles County.',
  },
  citations: [
    { kind: 'web', url: 'https://a.example/apply', sourceId: 'a' },
    { kind: 'web', url: 'javascript:alert(1)', sourceId: 'bad' },
  ],
};

const NOW = new Date('2026-10-06T12:00:00.000Z');

describe('buildDiscoveredGrantRow', () => {
  it('maps the carried card to a researching nonprofit_grant_applications row with provenance', () => {
    const row = buildDiscoveredGrantRow('np-1', carriedCard, NOW.toISOString());
    expect(row).not.toBeNull();
    expect(row).toMatchObject({
      nonprofit_id: 'np-1',
      funder_name: 'Funder A',
      grant_name: 'Family Housing Fund',
      title: 'Family Housing Fund',
      status: 'researching',
      focus_area: 'housing, families',
    });
    // The full proposal deadline wins over the display deadline when both are dates.
    expect(row?.deadline).toBe(new Date('January 15, 2027').toISOString());
    expect(row?.notes).toContain('https://a.example/apply');
    const extract = row?.extracted_data[DISCOVERY_EXTRACT_KEY] as Record<string, unknown>;
    expect(extract.source).toBe('phil.find_grants_live');
    expect(extract.saved_at).toBe(NOW.toISOString());
    expect(extract.card_id).toBe(carriedCard.id);
    expect(extract.citation_urls).toEqual(['https://a.example/apply']);
    expect(extract.facts).toMatchObject({ awardsCount: 12, indirectCostCap: 10 });
    // Never a guessed request amount.
    expect(row).not.toHaveProperty('amount_requested');
  });

  it('leaves the deadline empty when the page gave no calendar date', () => {
    expect(deadlineIso('Rolling')).toBeNull();
    expect(deadlineIso('Unknown')).toBeNull();
    expect(deadlineIso('Not stated')).toBeNull();
    const row = buildDiscoveredGrantRow(
      'np-1',
      { id: 'c', title: 'Funder B', data: { program: 'Open Fund', deadline: 'Rolling' } },
      NOW.toISOString(),
    );
    expect(row?.deadline).toBeNull();
    expect(row?.focus_area).toBeNull();
  });

  it('refuses a card with no funder or program', () => {
    expect(buildDiscoveredGrantRow('np-1', { id: 'x', data: {} }, NOW.toISOString())).toBeNull();
    expect(buildDiscoveredGrantRow('', carriedCard, NOW.toISOString())).toBeNull();
  });
});

function fakeClient(existing: Array<{ id: string }>, insertError: string | null = null) {
  const inserted: DiscoveredGrantRow[] = [];
  const tables: string[] = [];
  const client = {
    from: (table: 'nonprofit_grant_applications') => {
      tables.push(table);
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({ limit: async () => ({ data: existing, error: null }) }),
            }),
          }),
        }),
        insert: (row: DiscoveredGrantRow) => {
          inserted.push(row);
          return {
            select: () => ({
              single: async () =>
                insertError
                  ? { data: null, error: { message: insertError } }
                  : { data: { id: 'new-id' }, error: null },
            }),
          };
        },
      };
    },
  };
  return { client, inserted, tables };
}

describe('saveDiscoveredGrantOpportunity', () => {
  it('writes the full card facts once', async () => {
    const { client, inserted, tables } = fakeClient([]);
    const result = await saveDiscoveredGrantOpportunity('np-1', carriedCard, {
      client,
      now: () => NOW,
    });
    expect(result).toEqual({ status: 'saved', id: 'new-id', program: 'Family Housing Fund' });
    expect(tables).toEqual(['nonprofit_grant_applications', 'nonprofit_grant_applications']);
    expect(inserted).toHaveLength(1);
    expect(inserted[0].extracted_data[DISCOVERY_EXTRACT_KEY]).toMatchObject({
      facts: { loiDeadline: 'November 3, 2026', registrationNeeds: ['SAM.gov', 'UEI'] },
    });
  });

  it('does not write twice when the org already tracks it', async () => {
    const { client, inserted } = fakeClient([{ id: 'old-id' }]);
    const result = await saveDiscoveredGrantOpportunity('np-1', carriedCard, { client });
    expect(result).toEqual({
      status: 'already_tracked',
      id: 'old-id',
      program: 'Family Housing Fund',
    });
    expect(inserted).toHaveLength(0);
  });

  it('reports a refused write instead of claiming success', async () => {
    const { client } = fakeClient([], 'new row violates row-level security policy');
    const result = await saveDiscoveredGrantOpportunity('np-1', carriedCard, { client });
    expect(result).toEqual({
      status: 'error',
      message: 'new row violates row-level security policy',
    });
  });
});
