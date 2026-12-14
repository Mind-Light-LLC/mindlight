import { describe, expect, it } from 'vitest';
import {
  campaignsPageFixture,
  cardCampaigns,
  commitmentsFor,
  giftTotalsOf,
  readOf,
  shownCampaign,
} from './campaignsPageData';

const { campaigns, pledges, reads } = campaignsPageFixture();
const BARE = { status: null, goal: null, startDate: null, endDate: null, document: null };

describe('readOf', () => {
  it('is failed on a message, and otherwise loading or ready', () => {
    expect(readOf(true, null)).toEqual({ state: 'loading', error: null });
    expect(readOf(false, '')).toEqual({ state: 'ready', error: null });
    expect(readOf(true, 'Network down')).toEqual({ state: 'failed', error: 'Network down' });
  });
});

describe('cardCampaigns', () => {
  it('types the rows of today, and keeps what is unknown apart from zero', () => {
    const saved = { html: '<p>Case</p>', word_count: 1, updated_at: '2026-11-10' };
    const rows = [
      { id: 7, name: ' Stage Door ', status: 'active', goal: '1200000', document_content: saved },
      { id: 'c2', name: 'No goal', goal: 0, document_content: { html: '', word_count: 0 } },
      { id: 'c3', name: 'Dated', start_date: '2026-02-01', end_date: '2028-07-31' },
      // Invented by today's hook from a gift label, with a goal nobody set.
      { id: 'derived-0', name: 'General Fund', goal: 150, isGenerated: true },
      { id: 'c4' },
      { name: 'No id' },
      null,
    ];
    const document = { words: 1, savedAt: '2026-11-10' };
    expect(cardCampaigns(rows)).toEqual([
      { ...BARE, id: '7', name: 'Stage Door', status: 'active', goal: 1_200_000, document },
      { ...BARE, id: 'c2', name: 'No goal' },
      { ...BARE, id: 'c3', name: 'Dated', startDate: '2026-02-01', endDate: '2028-07-31' },
    ]);
    expect(cardCampaigns(undefined)).toEqual([]);
  });
});

describe('shownCampaign', () => {
  it('shows the one asked for, else the newest active, else the newest, else none', () => {
    expect(shownCampaign(campaigns)?.id).toBe('camp-stage');
    expect(shownCampaign(campaigns, 'camp-winter')?.id).toBe('camp-winter');
    expect(shownCampaign(campaigns, 'gone')?.id).toBe('camp-stage');
    expect(shownCampaign([campaigns[0]])?.id).toBe('camp-winter');
    expect(shownCampaign([])).toBeNull();
  });
});

describe('giftTotalsOf', () => {
  it('keys totals by campaign and leaves out a row it cannot read, never zeroing it', () => {
    const rows = [
      { campaign_id: 'c1', raised_derived: '36000', gifts_count: 30 },
      { campaign_id: 'c2', raised_derived: 0, gifts_count: 0 },
      { campaign_id: 'c3', raised_derived: null, gifts_count: 4 },
      { campaign_id: null, raised_derived: 5, gifts_count: 1 },
      null,
    ];
    const read = { c1: { received: 36_000, gifts: 30 }, c2: { received: 0, gifts: 0 } };
    expect(giftTotalsOf(rows)).toEqual(read);
    expect(giftTotalsOf(null)).toEqual({});
  });
});

describe('commitmentsFor', () => {
  it('counts open pledges naming the campaign, and the nameless ones apart', () => {
    expect(commitmentsFor(pledges, 'stage door')).toEqual({
      amounts: [250_000, 100_000, 26_000],
      promised: 376_000,
      paid: 76_000,
      unattributedCount: 1,
    });
  });

  it('attributes nothing to a campaign with no name, or one only closed pledges name', () => {
    const none = { amounts: [], promised: 0, paid: 0, unattributedCount: 1 };
    expect(commitmentsFor(pledges, '  ')).toEqual(none);
    expect(commitmentsFor(pledges, 'Winter Appeal')).toEqual(none);
  });

  it('never counts more paid than was promised', () => {
    const overpaid = [{ campaign: 'A', status: 'active', total_amount: 100, received_amount: 500 }];
    expect(commitmentsFor(overpaid, 'A').paid).toBe(100);
  });
});

describe('campaignsPageFixture', () => {
  it('is a fresh copy every call, with every read ready', () => {
    const again = campaignsPageFixture();
    expect(again.campaigns).not.toBe(campaigns);
    expect(new Set(Object.values(reads))).toEqual(new Set([readOf(false, null)]));
    expect([again.campaign?.id, again.prospects, again.phaseId]).toEqual(['camp-stage', null, null]);
    expect(campaignsPageFixture({ campaigns: [] }).campaign).toBeNull();
  });
});
