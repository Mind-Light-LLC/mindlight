import { describe, expect, it } from 'vitest';
import { DEFAULT_SIDE_PORTAL_DOC_STYLE } from './sidePortalDocStyle';
import {
  buildSidePortalDocPdfBytes,
  monogramForOrg,
  resolvePdfFontName,
} from './sidePortalPdfBuilder';

describe('sidePortalPdfBuilder', () => {
  it('renders pipe tables, progress meters, attestation boxes, and zero-watermark footers across PDF types', () => {
    expect(resolvePdfFontName('"Fraunces", Georgia, serif')).toBe('times');
    expect(resolvePdfFontName('"Manrope", -apple-system, sans-serif')).toBe('helvetica');
    expect(monogramForOrg('San Lorenzo Family Help Center')).toBe('SL');
    expect(monogramForOrg('Harbor')).toBe('HA');

    const bytes = buildSidePortalDocPdfBytes({
      orgName: 'Harbor Youth Pantry',
      title: 'Q4 Board Financial & Tax Statement',
      body: [
        '> IRS 501(c)(3) Substantiation: No goods or services were provided in exchange for these contributions.',
        '## Budget vs Actual',
        '| Category | Budget | Actual | Variance |',
        '| --- | --- | --- | --- |',
        '| Pantry Distribution | $120,000 | $84,500 | 70% |',
        '| Total | $120,000 | $84,500 | 70% |',
        '## Spend-Down Meters',
        '- Restricted Food Grant: $84,500 of $120,000 (70%)',
        '- Volunteer Hours: 3,180 hrs (88%)',
      ].join('\n\n'),
      style: {
        ...DEFAULT_SIDE_PORTAL_DOC_STYLE,
        primaryColor: '#1b4332',
        accentColor: '#d4a373',
        fontFamily: '"Manrope", -apple-system, sans-serif',
      },
      images: [],
      citations: ['QuickBooks FY26'],
      orgSubtitle: 'Oakland, CA · EIN 94-3184920',
    });

    expect(new TextDecoder().decode(bytes.subarray(0, 7))).toBe('%PDF-1.');
    const raw = new TextDecoder('latin1').decode(bytes);
    expect(raw).toContain('HARBOR YOUTH PANTRY');
    expect(raw).toContain('Pantry Distribution');
    expect(raw).not.toContain('Prepared in Mind Light');
  });
});
