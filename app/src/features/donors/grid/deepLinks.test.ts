import { describe, expect, it } from 'vitest';
import { DONORS_KNOWN_TABS, DONORS_RETIRED_TAB_HOMES } from '../donorsTabGroups';
import { DONORS_CARD_KEYS, donorsDeepLink, type DonorsDeepLink } from './deepLinks';

/** Every live and retired Donors tab id, and the card its old address now opens. */
const EXPECTED: Record<string, DonorsDeepLink | null> = {
  today: null,
  directory: { card: 'directory' },
  segments: { card: 'segments' },
  commitments: { card: 'commitments' },
  outreach: { card: 'outreach', outreachState: 'drafts' },
  automations: { card: 'automations' },
  reports: { card: 'giving' },
  briefs: { card: 'directory' },
  gifts: { card: 'commitments' },
  pledges: { card: 'commitments' },
  recurring: { card: 'commitments' },
  mailers: { card: 'outreach', outreachState: 'drafts' },
  activity: { card: 'outreach', outreachState: 'waiting' },
};

const tabIds = [...DONORS_KNOWN_TABS, ...Object.keys(DONORS_RETIRED_TAB_HOMES)];

describe('donorsDeepLink', () => {
  it('has an answer for every live and retired Donors tab id, so a new tab must pick one', () => {
    expect([...tabIds].sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(tabIds)('opens the right card for %s', (tabId) => {
    expect(donorsDeepLink(tabId)).toEqual(EXPECTED[tabId]);
  });

  it('only ever names a Donors card from pages.md', () => {
    for (const tabId of tabIds) {
      const link = donorsDeepLink(tabId);
      if (link) expect(DONORS_CARD_KEYS).toContain(link.card);
    }
  });

  it('reads an unknown id as the page itself', () => {
    expect(donorsDeepLink('')).toBeNull();
    expect(donorsDeepLink('ledger')).toBeNull();
    expect(donorsDeepLink('toString')).toBeNull();
  });
});
