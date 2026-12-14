import { describe, it, expect } from 'vitest';
import {
  leadGiftPercentOfGoal,
  leadGiftSubvalue,
  normalizeCampaignName,
  readLeadGift,
  type CampaignPledgeLike,
} from './leadGift';

const pledge = (over: Partial<CampaignPledgeLike> = {}): CampaignPledgeLike => ({
  total_amount: 1000,
  status: 'active',
  campaign: 'Building Fund',
  ...over,
});

describe('readLeadGift', () => {
  it('takes the LARGEST pledge naming the campaign, not the sum', () => {
    const reading = readLeadGift(
      [
        pledge({ total_amount: 25000 }),
        pledge({ total_amount: 100000 }),
        pledge({ total_amount: 5000 }),
      ],
      'Building Fund',
    );
    expect(reading.amount).toBe(100000);
    expect(reading.attributedCount).toBe(3);
    expect(reading.measured).toBe(true);
  });

  it('matches the campaign name trimmed and case-folded', () => {
    const reading = readLeadGift([pledge({ campaign: '  building FUND ' })], 'Building Fund');
    expect(reading.measured).toBe(true);
    expect(reading.amount).toBe(1000);
  });

  it('does NOT attribute a pledge that names no campaign', () => {
    const reading = readLeadGift(
      [pledge({ campaign: null, total_amount: 500000 }), pledge({ campaign: '   ' })],
      'Building Fund',
    );
    expect(reading.measured).toBe(false);
    expect(reading.amount).toBe(0);
    expect(reading.attributedCount).toBe(0);
    expect(reading.unattributedCount).toBe(2);
  });

  it('does NOT attribute a pledge naming a DIFFERENT campaign', () => {
    const reading = readLeadGift(
      [pledge({ campaign: 'Annual Fund', total_amount: 900000 })],
      'Building Fund',
    );
    expect(reading.measured).toBe(false);
    expect(reading.amount).toBe(0);
    // It names a campaign, so it is not unattributed either. It is elsewhere.
    expect(reading.unattributedCount).toBe(0);
  });

  it('ignores cancelled and written-off pledges', () => {
    const reading = readLeadGift(
      [
        pledge({ total_amount: 80000, status: 'cancelled' }),
        pledge({ total_amount: 60000, status: 'written_off' }),
        pledge({ total_amount: 10000, status: 'fulfilled' }),
      ],
      'Building Fund',
    );
    expect(reading.amount).toBe(10000);
    expect(reading.attributedCount).toBe(1);
  });

  it('is unmeasured when the campaign has no name to match on', () => {
    const reading = readLeadGift([pledge({ campaign: null })], '   ');
    expect(reading.measured).toBe(false);
    expect(reading.attributedCount).toBe(0);
    expect(reading.unattributedCount).toBe(1);
  });

  it('is unmeasured, not zero-measured, on an empty or missing list', () => {
    expect(readLeadGift([], 'Building Fund').measured).toBe(false);
    expect(readLeadGift(null, 'Building Fund').measured).toBe(false);
    expect(readLeadGift(undefined, 'Building Fund').unattributedCount).toBe(0);
  });

  it('treats an unusable amount as zero rather than NaN', () => {
    const reading = readLeadGift(
      [pledge({ total_amount: null }), pledge({ total_amount: -50 })],
      'Building Fund',
    );
    expect(reading.amount).toBe(0);
    // The rows exist, so the reading IS measured; it just has nothing in it.
    expect(reading.measured).toBe(true);
  });
});

describe('leadGiftPercentOfGoal', () => {
  it('is the share of the goal when measured', () => {
    const reading = readLeadGift([pledge({ total_amount: 250000 })], 'Building Fund');
    expect(leadGiftPercentOfGoal(reading, 1000000)).toBe(25);
  });

  it('is zero on an unmeasured reading, so the >20% item cannot self-complete', () => {
    const reading = readLeadGift([], 'Building Fund');
    expect(leadGiftPercentOfGoal(reading, 1000000)).toBe(0);
  });

  it('is zero rather than Infinity when the goal is missing or zero', () => {
    const reading = readLeadGift([pledge({ total_amount: 250000 })], 'Building Fund');
    expect(leadGiftPercentOfGoal(reading, 0)).toBe(0);
    expect(leadGiftPercentOfGoal(reading, null)).toBe(0);
    expect(leadGiftPercentOfGoal(reading, undefined)).toBe(0);
  });
});

describe('leadGiftSubvalue', () => {
  it('says the share and the count when measured', () => {
    const reading = readLeadGift(
      [pledge({ total_amount: 250000 }), pledge({ total_amount: 1000 })],
      'Building Fund',
    );
    expect(leadGiftSubvalue(reading, 25)).toBe('25% of goal · 2 pledges');
  });

  it('singularises one pledge', () => {
    const reading = readLeadGift([pledge({ total_amount: 250000 })], 'Building Fund');
    expect(leadGiftSubvalue(reading, 25)).toBe('25% of goal · 1 pledge');
  });

  it('never says a percentage when nothing was measured', () => {
    const reading = readLeadGift([pledge({ campaign: null })], 'Building Fund');
    expect(leadGiftSubvalue(reading, 0)).toBe('1 pledge names no campaign');
    expect(leadGiftSubvalue(reading, 0)).not.toMatch(/%/);
  });

  it('pluralises unattributed pledges', () => {
    const reading = readLeadGift(
      [pledge({ campaign: null }), pledge({ campaign: null })],
      'Building Fund',
    );
    expect(leadGiftSubvalue(reading, 0)).toBe('2 pledges name no campaign');
  });

  it('says plainly when there is nothing on record at all', () => {
    expect(leadGiftSubvalue(readLeadGift([], 'Building Fund'), 0)).toBe('No pledges recorded yet');
  });
});

describe('normalizeCampaignName', () => {
  it('folds case and trims, and reads null as empty', () => {
    expect(normalizeCampaignName('  Capital Campaign ')).toBe('capital campaign');
    expect(normalizeCampaignName(null)).toBe('');
    expect(normalizeCampaignName(undefined)).toBe('');
  });
});
