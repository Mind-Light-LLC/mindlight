import { describe, expect, it } from 'vitest';
import {
  buildRenewalDraft,
  deriveEntries,
  formatChain,
  hasJurisdictionOverlay,
  resolveParty,
} from './whereYouOperateStaging';

describe('whereYouOperateStaging', () => {
  it('formats US federal and state jurisdiction chains in plain names', () => {
    expect(formatChain({ jurisdiction_code: 'US', state: 'US-CA' })).toBe(
      'United States (federal) and California',
    );
    expect(formatChain({ jurisdiction_code: 'US', state: '' })).toBe('United States (federal)');
    expect(formatChain({ jurisdiction_code: 'GB', state: 'ENG' })).toBe(
      'United Kingdom and England',
    );
    expect(formatChain(null)).toBe('Unrecorded jurisdiction');
  });

  it('resolves directed finance coordinator recipient and executive signer from team roster', () => {
    const np = { id: 'np-1', name: 'All Peoples Community Center', ein: '95-1691306' };
    const party = resolveParty(
      'All Peoples Community Center',
      np,
      'brandy@allpeoplescc.org',
      {
        team: [
          {
            profile_id: 'u-1',
            full_name: 'Brandy Muniz',
            email: 'brandy@allpeoplescc.org',
            role: 'executive_director',
          },
          {
            profile_id: 'u-2',
            full_name: 'Elena Morales',
            email: 'elena@allpeoplescc.org',
            role: 'treasurer',
          },
        ],
      } as never,
      { user: { id: 'u-1' }, profile: { full_name: 'Brandy Muniz', role: 'executive_director' } },
    );

    expect(party).toEqual([
      'Elena Morales',
      'Finance & Compliance Lead',
      'elena@allpeoplescc.org',
      'Brandy Muniz',
      'Executive Director',
      'u-1',
    ]);

    const entries = deriveEntries(true, new Map(), {
      'ca-rrf1': { status: 'Renewal due', renewalDate: '2027-05-15' },
    });
    expect(entries['state-solicitation']?.status).toBe('Current');
    expect(deriveEntries(false, new Map(), {})['state-solicitation']?.status).toBe('Pending');
    expect(
      deriveEntries(
        hasJurisdictionOverlay({ jurisdiction_code: 'ZZ', state: 'XX' }),
        new Map(),
        {},
      )['ca-rrf1']?.status,
    ).toBe('Pending');
    for (const invalidState of ['zz-xx', 'us-ca:something', 'undefined']) {
      const overlay = hasJurisdictionOverlay({ jurisdiction_code: 'US', state: invalidState });
      expect(overlay).toBe(false);
      const invalidEntries = deriveEntries(overlay, new Map(), {});
      expect(invalidEntries['ca-rrf1']?.status).toBe('Pending');
      expect(invalidEntries['state-solicitation']?.status).toBe('Pending');
    }
    const draft = buildRenewalDraft(
      'np-1',
      'All Peoples Community Center',
      np,
      'United States (federal) and California',
      entries,
      party,
    );
    expect(draft.subject).toContain('United States (federal) and California');
    expect(draft.subject).not.toContain('US-FED');
    expect(draft.subject).not.toContain('US-CA');
    expect(draft.donorName).toBe('Elena Morales');
    expect(draft.donorEmail).toBe('elena@allpeoplescc.org');
    expect(draft.fallbackBody).toContain('Dear Elena Morales,');
    expect(draft.fallbackBody).toContain('EIN 95-1691306');
    expect(draft.fallbackBody).toContain('2027-05-15');
    expect(draft.fallbackBody).toContain('Brandy Muniz');
    expect(draft.fallbackBody).not.toMatch(/\[.*\]/);
  });
});
