import { describe, expect, it } from 'vitest';
import { JURISDICTIONS } from '@lib/jurisdiction';
import {
  WORLD_COUNTRIES,
  WORLD_COUNTRY_OPTIONS,
  countryNameForCode,
  resolveWorldJurisdiction,
} from './worldCountries';

describe('WORLD_COUNTRIES and WORLD_COUNTRY_OPTIONS', () => {
  it('covers all ~249 ISO 3166-1 alpha-2 countries with unique uppercase codes', () => {
    expect(WORLD_COUNTRIES.length).toBeGreaterThanOrEqual(245);
    expect(WORLD_COUNTRIES.length).toBeLessThanOrEqual(255);

    const codes = WORLD_COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const entry of WORLD_COUNTRIES) {
      expect(entry.code).toMatch(/^[A-Z]{2}$/);
      expect(entry.name.trim().length).toBeGreaterThan(1);
    }
    expect(WORLD_COUNTRY_OPTIONS.length).toBe(WORLD_COUNTRIES.length);
    expect(WORLD_COUNTRY_OPTIONS[0]).toEqual({ label: 'United States', value: 'US' });
  });

  it('places the 19 profiled JURISDICTIONS first, followed by remaining world countries alphabetically', () => {
    const leadingCodes = WORLD_COUNTRIES.slice(0, JURISDICTIONS.length).map((c) => c.code);
    expect(leadingCodes).toEqual(JURISDICTIONS.map((j) => j.code));

    const tail = WORLD_COUNTRIES.slice(JURISDICTIONS.length);
    expect(tail.length).toBeGreaterThan(220);
    for (let i = 1; i < tail.length; i += 1) {
      expect(tail[i - 1].name.localeCompare(tail[i].name, 'en')).toBeLessThanOrEqual(0);
    }
  });

  it('includes profiled and unprofiled countries across every region with English names', () => {
    const byCode = new Map(WORLD_COUNTRIES.map((c) => [c.code, c.name]));
    expect(byCode.get('US')).toBe('United States');
    expect(byCode.get('CA')).toBe('Canada');
    expect(byCode.get('GB')).toBe('United Kingdom');
    expect(byCode.get('IN')).toBe('India');
    expect(byCode.get('KE')).toBe('Kenya');
    expect(byCode.get('BD')).toBe('Bangladesh');
    expect(byCode.get('FR')).toBe('France');
    expect(byCode.get('BR')).toBe('Brazil');
    expect(byCode.get('JP')).toBe('Japan');
    expect(byCode.get('JO')).toBe('Jordan');
    expect(countryNameForCode('ke')).toBe('Kenya');
  });
});

describe('resolveWorldJurisdiction', () => {
  it('delegates to resolveJurisdiction for profiled jurisdictions and empty inputs', () => {
    const us = resolveWorldJurisdiction('US');
    expect(us.code).toBe('US');
    expect(us.identityLabel).toBe('Employer Identification Number (EIN)');
    expect(us.identityShortLabel).toBe('EIN');
    expect(us.registryWired).toBe(true);

    const blank = resolveWorldJurisdiction('');
    expect(blank.code).toBe('US');

    const canada = resolveWorldJurisdiction('ca');
    expect(canada.code).toBe('CA');
    expect(canada.identityLabel).toBe('CRA Business Number (BN/RR)');

    const kenya = resolveWorldJurisdiction('ke');
    expect(kenya.code).toBe('KE');
    expect(kenya.identityLabel).toBe('NGO Registration Number');
  });

  it('synthesizes a safe human-named ClientJurisdictionProfile for unprofiled ISO-2 countries', () => {
    const bangladesh = resolveWorldJurisdiction('bd');
    expect(bangladesh.code).toBe('BD');
    expect(bangladesh.name).toBe('Bangladesh');
    expect(bangladesh.identityLabel).toBe('Registration or tax ID (optional if pending)');
    expect(bangladesh.identityShortLabel).toBe('Registration No.');
    expect(bangladesh.identityMask).toBeNull();
    expect(bangladesh.identityPattern).toBe('^[A-Z0-9./ -]{3,40}$');
    expect(bangladesh.identityHelpText).toBe(
      'Enter your national charity or registration number if issued, or leave blank while pending.',
    );
    expect(bangladesh.identityAuthority).toBe('National registration authority');
    expect(bangladesh.registryWired).toBe(false);
    expect(bangladesh.currency).toBe('BDT');
  });
});
