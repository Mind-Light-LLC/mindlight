import { describe, expect, it } from 'vitest';
import {
  JURISDICTIONS,
  formatJurisdictionMoney,
  identityMismatchMessage,
  isKnownJurisdiction,
  jurisdictionForOrg,
  matchesIdentityPattern,
  normalizeIdentifier,
  resolveJurisdiction,
} from './index';
import { formatCurrencyAmount, formatOrgMoney } from './formatOrgMoney';

describe('resolveJurisdiction', () => {
  it('never fails, whatever it is handed', () => {
    for (const input of ['', '  ', 'ca', ' CA ', 'not-a-country', null, undefined]) {
      const profile = resolveJurisdiction(input as string | null | undefined);
      expect(profile.code.length).toBeGreaterThanOrEqual(2);
      expect(profile.identityLabel.length).toBeGreaterThan(0);
    }
  });

  it('defaults to the United States for an empty code', () => {
    // The whole pre-spine fleet is US registered, so empty means US rather than
    // unknown. Getting this wrong would relabel every existing organization.
    expect(resolveJurisdiction('').code).toBe('US');
    expect(resolveJurisdiction(null).code).toBe('US');
  });

  it('gives an unlisted country the conservative fallback, not a wall', () => {
    const jordan = resolveJurisdiction('JO');
    expect(isKnownJurisdiction('JO')).toBe(false);
    expect(jordan.tier).toBe('attested_workspace');
    expect(jordan.railHeld).toBe(true);
    expect(jordan.registryWired).toBe(false);
  });

  it('carries the full registry', () => {
    expect(JURISDICTIONS.length).toBe(19);
    for (const code of ['US', 'CA', 'GB', 'AU', 'BR', 'JP']) {
      expect(isKnownJurisdiction(code)).toBe(true);
    }
  });

  it('exposes the EFFECTIVE tier, never the declared one', () => {
    // Canada declares verified_giving but no CRA adapter is reachable, so a
    // browser must not render a capability claim the server would refuse.
    expect(resolveJurisdiction('CA').tier).toBe('attested_workspace');
    expect(resolveJurisdiction('US').tier).toBe('full_operations');
  });
});

describe('identifier validation', () => {
  it('normalizes human formatting', () => {
    expect(normalizeIdentifier('12-3456789')).toBe('123456789');
    expect(normalizeIdentifier('123456789 RR 0001')).toBe('123456789RR0001');
    expect(normalizeIdentifier(null)).toBe('');
  });

  it('accepts each country its own format and rejects the others', () => {
    const us = resolveJurisdiction('US');
    const ca = resolveJurisdiction('CA');
    const au = resolveJurisdiction('AU');

    expect(matchesIdentityPattern(us, '12-3456789')).toBe(true);
    expect(matchesIdentityPattern(ca, '123456789RR0001')).toBe(true);
    expect(matchesIdentityPattern(au, '51 824 753 556')).toBe(true);

    // The asymmetry that matters: nine digits is an EIN and NOT a Business
    // Number, so a fix that merely loosened validation would fail here.
    expect(matchesIdentityPattern(ca, '123456789')).toBe(false);
    expect(matchesIdentityPattern(us, '123456789RR0001')).toBe(false);
    expect(matchesIdentityPattern(us, '')).toBe(false);
  });

  it('names the country term in the mismatch message, never EIN', () => {
    const message = identityMismatchMessage(resolveJurisdiction('CA'));
    expect(message).toContain('Business Number');
    expect(message).not.toContain('EIN');
  });
});

describe('money and org resolution', () => {
  it('never renders a bare dollar sign for a non-USD currency', () => {
    // Intl with locale en-CA and currency CAD returns "$338,410" on its own,
    // which reads as USD anywhere two jurisdictions share a screen. That is a
    // reporting error, not a formatting preference, so it falls back to the code.
    const canada = formatJurisdictionMoney(resolveJurisdiction('CA'), 338410);
    expect(canada).toContain('338,410');
    expect(canada).toContain('CAD');
    expect(canada).not.toBe('$338,410');

    const australia = formatJurisdictionMoney(resolveJurisdiction('AU'), 226940);
    expect(australia).toContain('AUD');
  });

  it('leaves an already unambiguous symbol alone', () => {
    // Pounds, euros and yen need no disambiguation, so forcing a code on them
    // would be noise. The check is on the rendered output, not a currency list.
    expect(formatJurisdictionMoney(resolveJurisdiction('GB'), 1000)).toContain('£');
    expect(formatJurisdictionMoney(resolveJurisdiction('DE'), 1000)).toContain('€');
    expect(formatJurisdictionMoney(resolveJurisdiction('JP'), 1000)).toContain('1,000');
  });

  it('keeps the plain dollar sign for US dollars', () => {
    expect(formatJurisdictionMoney(resolveJurisdiction('US'), 412860)).toBe('$412,860');
  });

  it('formats an org row in that org currency, not a silent USD default', () => {
    expect(formatOrgMoney({ country: 'CA' }, 338410)).toContain('CAD');
    expect(formatOrgMoney({ country: 'US' }, 412860)).toBe('$412,860');
    const kenya = formatOrgMoney({ country: 'KE' }, 1000);
    expect(kenya).not.toMatch(/(^|[^A-Za-z])\$/);
    expect(kenya.includes('KES') || kenya.includes('KSh') || kenya.includes('Ksh')).toBe(true);
    const unknown = formatOrgMoney({ country: 'ZZ' }, 1000);
    expect(unknown).not.toMatch(/USD/);
    expect(unknown).not.toBe('$1,000');
  });

  it('formats a currency code without an org row', () => {
    expect(formatCurrencyAmount('USD', 50000, { maximumFractionDigits: 0 })).toBe('$50,000');
    expect(formatCurrencyAmount('CAD', 50000, { maximumFractionDigits: 0 })).toContain('CAD');
  });

  it('reads a nonprofit row through the coalesce chain', () => {
    // jurisdiction_code wins, country is the fallback for rows that predate the
    // spine, and an empty row is US.
    expect(jurisdictionForOrg({ jurisdiction_code: 'CA', country: 'US' }).code).toBe('CA');
    expect(jurisdictionForOrg({ country: 'AU' }).code).toBe('AU');
    expect(jurisdictionForOrg({}).code).toBe('US');
    expect(jurisdictionForOrg(null).code).toBe('US');
  });

  it('still prefers a stamped jurisdiction_code after the directory backfill', () => {
    expect(jurisdictionForOrg({ jurisdiction_code: 'CA', country: 'CA' }).code).toBe('CA');
    expect(jurisdictionForOrg({ jurisdiction_code: 'GB', country: 'GB' }).code).toBe('GB');
    expect(jurisdictionForOrg({ jurisdiction_code: 'CA', country: 'US' }).code).toBe('CA');
  });
});
