import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTERS, PRESETS } from './constants';
import { donorMatchesFilters } from './helpers';

const JULY = 7;
// September 2026 on a July-June year: FY2027 is open, FY2026 just ended.
const NOW = new Date('2026-09-15T00:00:00Z');
const ctx = { fiscalYearStartMonth: JULY, now: NOW };

const donor = (lastGift: string | null) => ({
  id: lastGift ?? 'none',
  name: 'Test',
  email: 't@example.com',
  totalGiven: 500,
  giftCount: 2,
  firstGift: '2019-01-01',
  lastGift,
  campaigns: [],
  sources: ['stripe'],
  avgGift: 250,
  affinity: { score: 50, tier: 'steady', riskLevel: 'healthy' },
});

const gaveThisYear = donor('2026-08-01');
const gaveLastYear = donor('2026-05-01');
const gaveLongAgo = donor('2021-03-01');
const neverGave = donor(null);

const applyPreset = (id: string) => {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`preset ${id} is missing`);
  return { ...DEFAULT_FILTERS, ...preset.filters };
};

const select = (filters: Record<string, unknown>) =>
  [gaveThisYear, gaveLastYear, gaveLongAgo, neverGave].filter((d) =>
    donorMatchesFilters(d, filters, ctx),
  );

describe('LYBUNT / SYBUNT presets', () => {
  it('ships both presets', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(expect.arrayContaining(['lybunt', 'sybunt']));
  });

  it('LYBUNT returns only the donor who lapsed last fiscal year', () => {
    expect(select(applyPreset('lybunt'))).toEqual([gaveLastYear]);
  });

  it('SYBUNT returns last year AND earlier, never the current or never givers', () => {
    // The superset behaviour, asserted at the level a user actually sees. If
    // this ever returns one row, the two buckets have been made disjoint again
    // and the most recoverable donors have silently left the appeal.
    expect(select(applyPreset('sybunt'))).toEqual([gaveLastYear, gaveLongAgo]);
  });

  it('a never-giver appears in neither lapsed list', () => {
    expect(select(applyPreset('lybunt'))).not.toContain(neverGave);
    expect(select(applyPreset('sybunt'))).not.toContain(neverGave);
  });

  it('the default filter set applies no fiscal filter at all', () => {
    expect(select({ ...DEFAULT_FILTERS })).toHaveLength(4);
  });
});

describe('fiscal anchoring vs the existing rolling window', () => {
  it('LYBUNT and the rolling recency filter disagree, which is the point', () => {
    // 2025-10-01 is under 365 days before NOW, so the existing recencyDays
    // filter calls this donor recent. Against a July-June year the gift landed
    // in the year that ended in June, so LYBUNT claims them.
    const octoberDonor = donor('2025-10-01');
    const rollingRecent = donorMatchesFilters(
      octoberDonor,
      { ...DEFAULT_FILTERS, recencyDays: [0, 365] },
      ctx,
    );
    const isLybunt = donorMatchesFilters(octoberDonor, applyPreset('lybunt'), ctx);
    expect(rollingRecent).toBe(true);
    expect(isLybunt).toBe(true);
  });

  it('the SAME gift is lapsed for a July org and current for a calendar org', () => {
    // A gift on 1 May 2026, read on 15 September 2026.
    //   July-June org: it landed in FY2026, which ended in June. LYBUNT.
    //   Calendar org:   it landed in 2026, the year still open. Current.
    // One donor, one gift date, opposite answers. This is the entire reason the
    // start month is stored per org rather than assumed, and the case a silent
    // default to January gets wrong for every non-calendar org.
    expect(donorMatchesFilters(gaveLastYear, applyPreset('lybunt'), ctx)).toBe(true);
    expect(
      donorMatchesFilters(gaveLastYear, applyPreset('lybunt'), {
        fiscalYearStartMonth: 1,
        now: NOW,
      }),
    ).toBe(false);
  });
});
