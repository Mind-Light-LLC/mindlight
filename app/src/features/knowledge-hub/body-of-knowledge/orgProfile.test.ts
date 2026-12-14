/**
 * Org profile composer. Pins the identity the page leads with, the formatting of the
 * infobox rows, and (load-bearing) that sparse rows drop rows instead of rendering
 * "null" or "$NaN" at the user.
 */
import { describe, expect, it } from 'vitest';
import { buildOrgProfile, formatCount, formatEin, formatPlace, formatUsd } from './orgProfile';

const label = (profile: ReturnType<typeof buildOrgProfile>, name: string) =>
  profile.infobox.find((item) => item.label === name)?.value;

describe('buildOrgProfile', () => {
  it('returns an empty profile for a null org rather than throwing', () => {
    expect(buildOrgProfile(null)).toEqual({
      name: null,
      tagline: null,
      lede: null,
      logoUrl: null,
      verified: false,
      infobox: [],
    });
  });

  it('leads with the description and falls back to the mission', () => {
    expect(buildOrgProfile({ description: 'We run a food bank.' }).lede).toBe(
      'We run a food bank.',
    );
    expect(buildOrgProfile({ mission_statement: 'End hunger.' }).lede).toBe('End hunger.');
    expect(buildOrgProfile({ description: '  ', mission_statement: 'End hunger.' }).lede).toBe(
      'End hunger.',
    );
    expect(buildOrgProfile({}).lede).toBeNull();
  });

  it('drops every row a sparse record has no value for', () => {
    // The whole point: a mostly-empty nonprofits row must not render blank rows.
    expect(buildOrgProfile({ name: 'Helping Hands' }).infobox).toEqual([]);
  });

  it('builds the infobox from the fields that are present', () => {
    const profile = buildOrgProfile({
      name: 'Helping Hands',
      category: 'Human Services',
      founded_year: 2014,
      ein: '123456789',
      city: 'Portland',
      state: 'OR',
      team_size: 12,
      annual_revenue: 1250000,
      website_url: 'https://helpinghands.org/',
    });
    expect(label(profile, 'Category')).toBe('Human Services');
    expect(label(profile, 'Founded')).toBe('2014');
    expect(label(profile, 'EIN')).toBe('12-3456789');
    expect(label(profile, 'Location')).toBe('Portland, OR');
    expect(label(profile, 'Team')).toBe('12');
    expect(label(profile, 'Annual revenue')).toBe('$1,250,000');
    expect(label(profile, 'Website')).toBe('helpinghands.org');
  });

  it('carries the full url in href while displaying the bare host', () => {
    const profile = buildOrgProfile({ website_url: 'https://helpinghands.org/about' });
    const site = profile.infobox.find((item) => item.label === 'Website');
    expect(site?.href).toBe('https://helpinghands.org/about');
  });

  it('marks verified only on a schema-legal verified status', () => {
    expect(buildOrgProfile({ verification_status: 'document_verified' }).verified).toBe(true);
    expect(buildOrgProfile({ verification_status: 'Fully_Verified' }).verified).toBe(true);
    // 'verified' is not a legal nonprofits.verification_status value; the old
    // check for it could never fire against real rows.
    expect(buildOrgProfile({ verification_status: 'verified' }).verified).toBe(false);
    expect(buildOrgProfile({ verification_status: 'pending' }).verified).toBe(false);
    expect(buildOrgProfile({}).verified).toBe(false);
  });

  it('never surfaces an internal score as a fact about the org', () => {
    const profile = buildOrgProfile({
      name: 'Helping Hands',
      // Present on the row, deliberately not in the infobox.
      ...({ trust_score: 88, quality_score: 91, financial_grade: 'A' } as Record<string, unknown>),
    });
    const labels = profile.infobox.map((item) => item.label).join(' ');
    expect(labels).not.toMatch(/trust|quality|grade/i);
  });
});

describe('formatters', () => {
  it('formats whole-dollar USD and rejects non-numbers', () => {
    expect(formatUsd(1250000)).toBe('$1,250,000');
    expect(formatUsd('1250000')).toBe('$1,250,000');
    expect(formatUsd(0)).toBe('$0');
    expect(formatUsd(null)).toBeNull();
    expect(formatUsd('not a number')).toBeNull();
  });

  it('formats counts and rejects non-numbers', () => {
    expect(formatCount(12400)).toBe('12,400');
    expect(formatCount(0)).toBe('0');
    expect(formatCount(undefined)).toBeNull();
  });

  it('hyphenates a 9-digit EIN and passes anything else through', () => {
    expect(formatEin('123456789')).toBe('12-3456789');
    expect(formatEin('12-3456789')).toBe('12-3456789');
    expect(formatEin('pending')).toBe('pending');
    expect(formatEin(null)).toBeNull();
  });

  it('prefers city and state, then either, then the freeform location', () => {
    expect(formatPlace({ city: 'Portland', state: 'OR' })).toBe('Portland, OR');

    // The stored street address wins. LA Regional Food Bank already held
    // "1734 E 41st St, Vernon, CA 90058" and the infobox rendered "Vernon, CA",
    // so the data was right and the display was throwing most of it away.
    expect(
      formatPlace({
        mailing_address: '1734 E 41st St, Vernon, CA 90058',
        city: 'Vernon',
        state: 'CA',
      }),
    ).toBe('1734 E 41st St, Vernon, CA 90058');

    // Falls back cleanly when no address is stored.
    expect(formatPlace({ mailing_address: null, city: 'Vernon', state: 'CA' })).toBe('Vernon, CA');
    expect(formatPlace({ city: 'Portland' })).toBe('Portland');
    expect(formatPlace({ state: 'OR' })).toBe('OR');
    expect(formatPlace({ location: 'Pacific Northwest' })).toBe('Pacific Northwest');
    expect(formatPlace({})).toBeNull();
  });
});
