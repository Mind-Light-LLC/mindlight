import { describe, expect, it } from 'vitest';
import {
  formatJurisdictionChain,
  formatJurisdictionSummary,
  hasJurisdictionOverlay,
  whereYouOperateFigureModel,
} from './jurisdictionFormat';

describe('jurisdictionFormat', () => {
  it('formats US federal + state in plain names without raw codes', () => {
    const summary = formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'US-CA' });
    expect(summary).toEqual({
      headline: 'United States (federal) and California',
      pill: 'Federal + state',
      ok: true,
      rows: [
        ['Federal rules', 'United States (federal)'],
        ['State overlay', 'California'],
      ],
      detail: 'United States (federal) and California rules bind Phil on every turn.',
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'NY' }).headline).toBe(
      'United States (federal) and New York',
    );
    expect(formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'DC' }).headline).toBe(
      'United States (federal) and District of Columbia',
    );
    expect(formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'PR' }).headline).toBe(
      'United States (federal) and Puerto Rico',
    );
    expect(hasJurisdictionOverlay({ jurisdiction_code: 'US', state: 'CA' })).toBe(true);
    expect(formatJurisdictionChain({ jurisdiction_code: 'US', state: 'CA' })).toBe(
      'United States (federal) and California',
    );
  });

  it('formats US-only, international, state-only, and unrecorded jurisdictions in plain names', () => {
    expect(formatJurisdictionSummary({ jurisdiction_code: 'US', state: '' })).toMatchObject({
      headline: 'United States (federal)',
      pill: 'State unrecorded',
      ok: false,
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'GB', state: 'ENG' })).toMatchObject({
      headline: 'United Kingdom and England',
      pill: 'Jurisdiction set',
      ok: true,
      rows: [
        ['Country', 'United Kingdom'],
        ['Subdivision', 'England'],
      ],
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'CA', state: 'CA-ON' })).toMatchObject({
      headline: 'Canada and Ontario',
      pill: 'Jurisdiction set',
      ok: true,
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'NZ', state: '' })).toMatchObject({
      headline: 'New Zealand',
      pill: 'Jurisdiction set',
      ok: true,
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'ZZ', state: '' })).toMatchObject({
      headline: 'Unrecognized jurisdiction',
      pill: 'Unrecognized jurisdiction',
      ok: false,
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'ZZ', state: 'XX' })).toMatchObject({
      headline: 'Unrecognized jurisdiction',
      pill: 'Unrecognized jurisdiction',
      ok: false,
    });
    expect(hasJurisdictionOverlay({ jurisdiction_code: 'ZZ', state: 'XX' })).toBe(false);
    expect(
      whereYouOperateFigureModel({ jurisdiction_code: 'ZZ', state: 'XX' }, { visibility: 'full' }),
    ).toMatchObject({
      value: { display: '0', unit: 'jurisdictions', zero: true },
      status: { label: 'Unrecognized jurisdiction', tone: 'warn' },
    });
    expect(formatJurisdictionSummary({ state: 'CA' })).toMatchObject({
      headline: 'California',
      pill: 'Country unrecorded',
      ok: false,
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'USA', state: 'CA' })).toMatchObject({
      headline: 'California',
      pill: 'Country unrecorded',
      ok: false,
    });
    expect(formatJurisdictionSummary(null)).toMatchObject({
      headline: 'Unrecorded',
      pill: 'Needs jurisdiction',
      ok: false,
    });
    expect(hasJurisdictionOverlay({ jurisdiction_code: 'US', state: '' })).toBe(false);
    expect(formatJurisdictionChain(null)).toBe('Unrecorded jurisdiction');
  });

  it('never leaks lowercase ISO-3166-2 codes, snake_case identifiers, or placeholder strings', () => {
    const gbOnly = formatJurisdictionSummary({ state: 'gb-eng' });
    expect(gbOnly.headline).toBe('England');
    expect(gbOnly.headline).not.toBe('gb-eng');

    const usGb = formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'gb-eng' });
    expect(usGb.headline).toBe('United States (federal) and England');
    expect(usGb.headline).not.toContain('gb-eng');

    const usCaOn = formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'ca-on' });
    expect(usCaOn.headline).toBe('United States (federal) and Ontario');
    expect(usCaOn.headline).not.toContain('ca-on');

    const usSnake = formatJurisdictionSummary({ jurisdiction_code: 'US', state: 'irs_bmf' });
    expect(usSnake).toMatchObject({
      headline: 'United States (federal)',
      pill: 'State unrecorded',
      ok: false,
    });
    expect(usSnake.headline).not.toContain('irs_bmf');

    for (const placeholder of ['None', 'null', 'n/a', 'unknown', 'undefined', 'tbd', 'nil']) {
      const res = formatJurisdictionSummary({ jurisdiction_code: 'US', state: placeholder });
      expect(res).toMatchObject({
        headline: 'United States (federal)',
        pill: 'State unrecorded',
        ok: false,
      });
      expect(hasJurisdictionOverlay({ jurisdiction_code: 'US', state: placeholder })).toBe(false);
    }

    expect(formatJurisdictionSummary({ jurisdiction_code: 'undefined', state: '' })).toMatchObject({
      headline: 'Unrecorded',
      pill: 'Needs jurisdiction',
      ok: false,
    });
    expect(formatJurisdictionSummary({ jurisdiction_code: 'XA', state: '' })).toMatchObject({
      headline: 'Unrecognized jurisdiction',
      pill: 'Unrecognized jurisdiction',
      ok: false,
    });
  });

  it('rejects colon-prefixed codes, unmapped XX-YY codes, and opaque slugs while keeping genuine prose', () => {
    for (const badState of [
      'us-ca:something',
      'zz-xx',
      'public-benefit-corp',
      'Q43229',
      '501c3',
      'paris',
    ]) {
      const res = formatJurisdictionSummary({ jurisdiction_code: 'US', state: badState });
      expect(res).toMatchObject({
        headline: 'United States (federal)',
        pill: 'State unrecorded',
        ok: false,
      });
      expect(res.headline).not.toContain(badState);
      expect(hasJurisdictionOverlay({ jurisdiction_code: 'US', state: badState })).toBe(false);
    }

    expect(formatJurisdictionSummary({ state: 'fr-paris' })).toMatchObject({
      headline: 'Unrecorded',
      pill: 'Needs jurisdiction',
      ok: false,
    });
    expect(hasJurisdictionOverlay({ state: 'fr-paris' })).toBe(false);

    expect(formatJurisdictionSummary({ jurisdiction_code: 'FR', state: 'fr-paris' })).toMatchObject(
      {
        headline: 'France',
        pill: 'Jurisdiction set',
        ok: true,
        rows: [
          ['Country', 'France'],
          ['Subdivision', 'Unrecorded'],
        ],
      },
    );
    expect(hasJurisdictionOverlay({ jurisdiction_code: 'FR', state: 'fr-paris' })).toBe(false);

    expect(
      formatJurisdictionSummary({ jurisdiction_code: 'FR', state: 'Ile-de-France' }),
    ).toMatchObject({
      headline: 'France and Ile-de-France',
      pill: 'Jurisdiction set',
      ok: true,
    });
    expect(
      formatJurisdictionSummary({ jurisdiction_code: 'AU', state: 'New South Wales' }),
    ).toMatchObject({
      headline: 'Australia and New South Wales',
      pill: 'Jurisdiction set',
      ok: true,
    });
    expect(
      formatJurisdictionSummary({ jurisdiction_code: 'IN', state: 'Maharashtra' }),
    ).toMatchObject({
      headline: 'India and Maharashtra',
      pill: 'Jurisdiction set',
      ok: true,
    });
  });

  it('builds a FigureModel with count leading and summary privacy enforced', () => {
    const fullUsCa = whereYouOperateFigureModel(
      { jurisdiction_code: 'US', state: 'US-CA' },
      { visibility: 'full' },
    );
    expect(fullUsCa).toEqual({
      value: { display: '2', unit: 'jurisdictions' },
      status: { label: 'Federal + state', tone: 'ok' },
      line: 'United States (federal) and California',
      action: { label: 'Review jurisdiction' },
    });

    const summaryUsCa = whereYouOperateFigureModel(
      { jurisdiction_code: 'US', state: 'US-CA' },
      { visibility: 'summary' },
    );
    expect(summaryUsCa).toEqual({
      value: { display: '2', unit: 'jurisdictions' },
      status: { label: 'Federal + state', tone: 'ok' },
      line: 'Federal and state rules active.',
    });
    expect(summaryUsCa.line).not.toContain('California');
    expect(summaryUsCa.line).not.toContain('US-CA');

    const usOnly = whereYouOperateFigureModel(
      { jurisdiction_code: 'US', state: '' },
      { visibility: 'full' },
    );
    expect(usOnly).toMatchObject({
      value: { display: '1', unit: 'jurisdiction' },
      status: { label: 'State unrecorded', tone: 'warn' },
      line: 'United States (federal). Add your operating state.',
    });

    const empty = whereYouOperateFigureModel(null, { visibility: 'full' });
    expect(empty).toMatchObject({
      value: { display: '0', unit: 'jurisdictions', zero: true },
      status: { label: 'Needs jurisdiction', tone: 'warn' },
      line: 'Country and state are unrecorded.',
    });
  });
});
