import { describe, expect, it } from 'vitest';
import { campaignsPageFixture, readOf } from '../data/campaignsPageData';
import {
  CAMPAIGNS_FAILED,
  NO_CAMPAIGN,
  SUMMARY_LINE,
  campaignNotReady,
  countText,
  percentOf,
  plural,
  usd,
} from './faceModel';

const page = campaignsPageFixture();
const campaignsRead = (campaigns: ReturnType<typeof readOf>) =>
  campaignNotReady({ ...page, reads: { ...page.reads, campaigns } });

describe('campaignNotReady', () => {
  it('waits on campaigns, says when they could not load, and says when there are none', () => {
    const failed = { state: 'failed', sentence: CAMPAIGNS_FAILED };
    expect(campaignsRead(readOf(true, null))).toEqual({ state: 'loading' });
    expect(campaignsRead(readOf(false, 'Network down'))).toEqual(failed);
    const none = { state: 'empty', sentence: NO_CAMPAIGN };
    expect(campaignNotReady({ ...page, campaign: null })).toEqual(none);
    expect(campaignNotReady(page)).toBeNull();
  });
});

describe('the words the faces share', () => {
  it('counts, prices and shares in plain words', () => {
    expect([plural(1, 'gift', 'gifts'), usd(1_200_000.4)]).toEqual(['1 gift', '$1,200,000']);
    expect([percentOf(1, 3), percentOf(5, 0), percentOf(5, null)]).toEqual([33, null, null]);
    expect([countText(-2), countText(1840), SUMMARY_LINE]).toEqual(['0', '1,840', 'Totals only.']);
  });
});
