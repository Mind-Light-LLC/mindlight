import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REPORT_STANDARDS,
  DOCUMENT_PAPER,
  formatAddressLine,
  isMindLightPlatformGold,
  letterheadFrom,
  normalizeHexColor,
  parseReportStandards,
  resolveZeroFingerprintMetadata,
  signatureLine,
} from './reportStandards';

describe('parseReportStandards', () => {
  it('reads an empty or missing bag as the defaults', () => {
    expect(parseReportStandards(undefined)).toEqual(DEFAULT_REPORT_STANDARDS);
    expect(parseReportStandards(null)).toEqual(DEFAULT_REPORT_STANDARDS);
    expect(parseReportStandards({})).toEqual(DEFAULT_REPORT_STANDARDS);
    expect(parseReportStandards('junk')).toEqual(DEFAULT_REPORT_STANDARDS);
    expect(parseReportStandards([1, 2])).toEqual(DEFAULT_REPORT_STANDARDS);
  });

  it('keeps known keys, trims text, and drops what it does not know', () => {
    const parsed = parseReportStandards({
      legalName: '  Riverbend Community Kitchen, Inc.  ',
      preparer: { name: 'A. Rivera', title: 'Finance Manager', role: 'dropped' },
      pageSize: 'A4',
      footer: { unaudited: false, mystery: true },
      mystery: 'dropped',
    });
    expect(parsed.legalName).toBe('Riverbend Community Kitchen, Inc.');
    expect(parsed.preparer).toEqual({ name: 'A. Rivera', title: 'Finance Manager' });
    expect(parsed.reviewer).toEqual({ name: '', title: '' });
    expect(parsed.pageSize).toBe('a4');
    expect(parsed.footer.unaudited).toBe(false);
    expect(parsed.footer.estimatesLabeled).toBe(true);
    expect(Object.keys(parsed).sort()).toEqual(
      ['footer', 'legalName', 'pageSize', 'preparer', 'reviewer', 'signer'].sort(),
    );
    expect(Object.keys(parsed.footer)).toHaveLength(5);
  });

  it('falls back on a wrong type instead of throwing', () => {
    const parsed = parseReportStandards({
      pageSize: 'tabloid',
      preparer: 'A. Rivera',
      footer: { unaudited: 'yes' },
    });
    expect(parsed.pageSize).toBe('letter');
    expect(parsed.preparer).toEqual({ name: '', title: '' });
    expect(parsed.footer.unaudited).toBe(true);
  });
});

describe('formatAddressLine', () => {
  it('joins whichever parts exist', () => {
    expect(
      formatAddressLine({
        mailing_address: '412 River Road, Suite 2',
        city: 'Riverbend',
        state: 'CO',
        postal_code: '80401',
      }),
    ).toBe('412 River Road, Suite 2, Riverbend, CO 80401');
    expect(formatAddressLine({ city: 'Riverbend', state: 'CO' })).toBe('Riverbend, CO');
    expect(formatAddressLine({ mailing_address: 'PO Box 9' })).toBe('PO Box 9');
    expect(formatAddressLine({ postal_code: '80401' })).toBe('80401');
  });

  it('is null when nothing is on file', () => {
    expect(formatAddressLine({})).toBeNull();
    expect(formatAddressLine({ city: '   ', state: null })).toBeNull();
  });
});

describe('letterheadFrom', () => {
  const org = {
    name: 'Riverbend Community Kitchen',
    ein: '00-0000000',
    mailing_address: '412 River Road, Suite 2',
    city: 'Riverbend',
    state: 'CO',
    postal_code: '80401',
    phone: '(303) 555-0142',
    website_url: 'https://riverbend.example',
    logo_url: 'https://cdn.example/logo.png',
    theme_color: 'ocean',
  };

  it('derives the letterhead from the organization columns and the bag', () => {
    const head = letterheadFrom({
      ...org,
      report_standards: { preparer: { name: 'A. Rivera', title: 'Finance Manager' } },
    });
    expect(head.displayName).toBe('Riverbend Community Kitchen');
    expect(head.addressLine).toBe('412 River Road, Suite 2, Riverbend, CO 80401');
    expect(head.ein).toBe('00-0000000');
    expect(head.phone).toBe('(303) 555-0142');
    expect(head.website).toBe('https://riverbend.example');
    expect(head.logoUrl).toBe('https://cdn.example/logo.png');
    expect(head.themeColor).toBe('ocean');
    expect(head.standards.preparer.name).toBe('A. Rivera');
    expect(head.taxExemptLine).toContain('Section 501(c)(3)');
    expect(head.taxExemptLine).toContain('EIN 00-0000000');
    expect(head.footerLines).toEqual([
      'Unaudited management report.',
      'Figures marked "estimate" are derived, not taken from a ledger.',
      head.taxExemptLine,
    ]);
  });

  it('never prints the tax-exempt line without an EIN, whatever the toggle says', () => {
    const head = letterheadFrom({
      ...org,
      ein: '  ',
      report_standards: { footer: { taxExemptLine: true } },
    });
    expect(head.ein).toBeNull();
    expect(head.taxExemptLine).toBeNull();
    expect(head.footerLines).not.toContainEqual(expect.stringContaining('501(c)(3)'));
  });

  it('omits the tax-exempt line when the toggle is off, even with an EIN', () => {
    const head = letterheadFrom({ ...org, report_standards: { footer: { taxExemptLine: false } } });
    expect(head.taxExemptLine).toBeNull();
  });

  it('prefers the legal name and falls back to the organization name', () => {
    expect(
      letterheadFrom({ ...org, report_standards: { legalName: 'Riverbend Kitchen, Inc.' } })
        .displayName,
    ).toBe('Riverbend Kitchen, Inc.');
    expect(letterheadFrom({ name: '' }).displayName).toBe('Organization');
    expect(letterheadFrom(null).displayName).toBe('Organization');
  });

  it('reads contact_phone when phone is empty and tolerates a thin record', () => {
    const head = letterheadFrom({ name: 'Thin Org', contact_phone: '555-0100' });
    expect(head.phone).toBe('555-0100');
    expect(head.addressLine).toBeNull();
    expect(head.logoUrl).toBeNull();
    expect(head.footerLines).toEqual([
      'Unaudited management report.',
      'Figures marked "estimate" are derived, not taken from a ledger.',
    ]);
  });
});

describe('signatureLine', () => {
  it('formats a named person with or without a title', () => {
    expect(signatureLine('Prepared by', { name: 'A. Rivera', title: 'Finance Manager' })).toBe(
      'Prepared by · A. Rivera, Finance Manager',
    );
    expect(signatureLine('Reviewed by', { name: 'M. Okafor', title: ' ' })).toBe(
      'Reviewed by · M. Okafor',
    );
  });

  it('is null when nobody is named', () => {
    expect(signatureLine('Prepared by', { name: '', title: 'Treasurer' })).toBeNull();
  });
});

describe('normalizeHexColor and Mind Light platform gold guard', () => {
  it('normalizes 3-digit and 6-digit hex colours and rejects named tokens', () => {
    expect(normalizeHexColor('#1E40AF')).toBe('#1e40af');
    expect(normalizeHexColor('abc')).toBe('#aabbcc');
    expect(normalizeHexColor('ocean')).toBeNull();
    expect(normalizeHexColor(null)).toBeNull();
    expect(DOCUMENT_PAPER.neutralRule).toBe('#d9d6cd');
  });

  it('flags Mind Light platform gold accents', () => {
    expect(isMindLightPlatformGold('#8b6c2f')).toBe(true);
    expect(isMindLightPlatformGold('9A7420')).toBe(true);
    expect(isMindLightPlatformGold('#1e40af')).toBe(false);
  });
});

describe('resolveZeroFingerprintMetadata', () => {
  it('defaults to zero-fingerprint external submission identity', () => {
    const head = letterheadFrom({
      name: 'Narika',
      report_standards: { legalName: 'Narika, Inc.' },
    });
    const meta = resolveZeroFingerprintMetadata({
      letterhead: head,
      revisionVersion: 4,
    });
    expect(meta).toEqual({
      author: 'Narika, Inc.',
      creator: '',
      producer: '',
      showRevisionLabel: false,
      revisionLabel: null,
      showVerificationSeal: false,
    });
  });

  it('allows explicit verification seal opt-in for audit or tax receipts while staying zero-fingerprint', () => {
    const meta = resolveZeroFingerprintMetadata({
      orgName: 'Riverbend Community Kitchen',
      includeVerificationSeal: true,
      revisionVersion: 2,
    });
    expect(meta.author).toBe('Riverbend Community Kitchen');
    expect(meta.creator).toBe('');
    expect(meta.showRevisionLabel).toBe(false);
    expect(meta.showVerificationSeal).toBe(true);
  });

  it('restores Mind Light creator and revision labels only when zeroFingerprint is explicitly false', () => {
    const meta = resolveZeroFingerprintMetadata({
      orgName: 'Riverbend Community Kitchen',
      zeroFingerprint: false,
      revisionVersion: 7,
    });
    expect(meta.creator).toBe('Mind Light');
    expect(meta.producer).toBe('Mind Light');
    expect(meta.showRevisionLabel).toBe(true);
    expect(meta.revisionLabel).toBe('Revision 7');
    expect(meta.showVerificationSeal).toBe(true);
  });
});
