import { describe, it, expect } from 'vitest';
import {
  CURATED_DISCOVER_DIRECTORY,
  GRANTS_DISCOVER_TAB_CAPABILITY,
  evaluateGrantOpportunityMatch,
  filterDiscoverSources,
  formatDiscoverSourceMeta,
  getDiscoverSourceLinks,
  getMatchDimensionChips,
  getMatchFeedbackLine,
  isGrantsDiscoverTabEnabled,
  parseOptionalUsd,
  readCapabilityList,
  type DiscoverDirectorySource,
} from './discoverTabModel';

const SAMPLE_SOURCES: DiscoverDirectorySource[] = [
  {
    id: 'ca-arts',
    name: 'California Arts Relief Opportunity',
    sourceType: 'state_portal',
    portalUrl: 'https://www.grants.ca.gov/grants/',
    ein: null,
    propublicaUrl: null,
    geographies: ['CA'],
    focusSummary: 'Verified California operating relief opportunity.',
    requires501c3: true,
    acceptsUnsolicited: true,
    rolling: false,
    deadlineIso: '2026-11-25',
    amountMinUsd: 25000,
    amountMaxUsd: 100000,
    matchPercent: 25,
  },
  {
    id: 'national-civic',
    name: 'National Civic Infrastructure Fund',
    sourceType: 'federal',
    portalUrl: 'https://www.grants.gov/search-grants',
    ein: '94-1236937',
    propublicaUrl: 'https://projects.propublica.org/nonprofits/organizations/941236937',
    geographies: ['US'],
    focusSummary: 'Nationwide public engagement grants.',
    requires501c3: true,
    acceptsUnsolicited: true,
    rolling: false,
    deadlineIso: '2026-10-01',
    amountMinUsd: 1500000,
    amountMaxUsd: 2000000,
    matchPercent: null,
  },
];

describe('discoverTabModel', () => {
  it('stays dark by default under D-2026-10-06a unless capability or override enables it', () => {
    expect(GRANTS_DISCOVER_TAB_CAPABILITY).toBe('grants.discover_tab');
    expect(isGrantsDiscoverTabEnabled()).toBe(false);
    expect(isGrantsDiscoverTabEnabled({ userCapabilities: ['phil.manage_page'] })).toBe(false);
    expect(isGrantsDiscoverTabEnabled({ userCapabilities: [GRANTS_DISCOVER_TAB_CAPABILITY] })).toBe(
      true,
    );
    expect(
      isGrantsDiscoverTabEnabled({ teamMemberCapabilities: [GRANTS_DISCOVER_TAB_CAPABILITY] }),
    ).toBe(true);
    expect(isGrantsDiscoverTabEnabled({ explicitOverride: true })).toBe(true);
    expect(
      isGrantsDiscoverTabEnabled({
        userCapabilities: [GRANTS_DISCOVER_TAB_CAPABILITY],
        explicitOverride: false,
      }),
    ).toBe(false);
    expect(readCapabilityList(['grants.discover_tab', 123])).toEqual(['grants.discover_tab']);
    expect(readCapabilityList(undefined)).toBeNull();
  });

  it('provides verified US portals and 990-PF foundations without fabricated deadlines', () => {
    const portals = CURATED_DISCOVER_DIRECTORY.filter((s) => s.sourceType === 'state_portal');
    const foundations = CURATED_DISCOVER_DIRECTORY.filter(
      (s) => s.sourceType === 'foundation_990pf',
    );
    expect(portals.some((s) => s.geographies.includes('CA'))).toBe(true);
    expect(foundations.some((s) => s.ein === '94-1236937' && Boolean(s.propublicaUrl))).toBe(true);
    expect(CURATED_DISCOVER_DIRECTORY.every((s) => s.deadlineIso === null)).toBe(true);
  });

  it('scores deadline, award amount, and org eligibility into eligible, needs_review, and blocked', () => {
    const eligible = evaluateGrantOpportunityMatch(
      { ...SAMPLE_SOURCES[0], matchPercent: null },
      { has501c3: true, orgState: 'CA', annualBudgetUsd: 500000 },
      '2026-11-01',
    );
    expect(eligible.verdict).toBe('eligible');
    expect(getMatchDimensionChips(eligible)).toEqual([
      ['Deadline', 'pass', '24d lead time'],
      ['Amount', 'pass', 'Fits org budget'],
      ['Eligibility', 'pass', 'Eligible'],
    ]);
    expect(getMatchFeedbackLine(eligible)).toBeNull();

    const tight = evaluateGrantOpportunityMatch(
      { ...SAMPLE_SOURCES[0], matchPercent: null },
      { has501c3: true, orgState: 'CA', annualBudgetUsd: 500000 },
      '2026-11-18',
    );
    expect(tight.verdict).toBe('needs_review');
    expect(getMatchFeedbackLine(tight)).toEqual({
      text: 'Check: Only 7 days left before deadline',
      urgent: false,
    });

    const blocked = evaluateGrantOpportunityMatch(
      SAMPLE_SOURCES[1],
      { has501c3: false, orgState: 'CA', annualBudgetUsd: 200000 },
      '2026-11-01',
    );
    expect(blocked.verdict).toBe('blocked');
    expect(blocked.disqualifiers).toEqual(
      expect.arrayContaining([
        'Submission deadline has passed',
        'Minimum award exceeds 2x organization annual budget',
        'Requires active 501(c)(3) tax-exempt status',
      ]),
    );
    expect(getMatchFeedbackLine(blocked)?.urgent).toBe(true);

    const matchBlocked = evaluateGrantOpportunityMatch(
      SAMPLE_SOURCES[0],
      { has501c3: true, orgState: 'NY', annualBudgetUsd: 500000, availableMatchUsd: 1000 },
      '2026-11-01',
    );
    expect(matchBlocked.disqualifiers).toEqual(
      expect.arrayContaining([
        'Geographic scope limited to CA',
        'Requires 25% cash match exceeding available match',
      ]),
    );
  });

  it('filters directory sources, parses USD inputs, and builds source metadata and links', () => {
    expect(
      filterDiscoverSources(SAMPLE_SOURCES, { query: '94-1236937', sourceType: 'all' }).map(
        (s) => s.id,
      ),
    ).toEqual(['national-civic']);
    expect(
      filterDiscoverSources(SAMPLE_SOURCES, { query: '', sourceType: 'state_portal' }).map(
        (s) => s.id,
      ),
    ).toEqual(['ca-arts']);
    expect(parseOptionalUsd('$450,000')).toBe(450000);
    expect(parseOptionalUsd('')).toBeNull();
    expect(formatDiscoverSourceMeta(SAMPLE_SOURCES[1])).toBe('Federal · EIN 94-1236937 · US');
    expect(getDiscoverSourceLinks(SAMPLE_SOURCES[1]).map((l) => l.label)).toEqual([
      'Open portal',
      '990-PF filing',
    ]);
  });
});
