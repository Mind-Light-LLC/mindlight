import { describe, expect, it } from 'vitest';
import {
  domainsAreRelated,
  evaluateEmailOrgMatch,
  extractEmailDomain,
  extractHostFromUrl,
  isGenericEmailDomain,
} from './emailDomainMatch';

describe('emailDomainMatch', () => {
  it('extracts email domains', () => {
    expect(extractEmailDomain('jane@stars.org')).toBe('stars.org');
    expect(extractEmailDomain('JANE@GoStars.org')).toBe('gostars.org');
    expect(extractEmailDomain('not-an-email')).toBeNull();
    expect(extractEmailDomain('a@b')).toBeNull();
  });

  it('extracts hosts from URLs with or without scheme', () => {
    expect(extractHostFromUrl('https://www.gostars.org')).toBe('gostars.org');
    expect(extractHostFromUrl('gostars.org')).toBe('gostars.org');
    expect(extractHostFromUrl('http://subsite.example.net/x')).toBe('subsite.example.net');
    expect(extractHostFromUrl('')).toBeNull();
  });

  it('flags generic personal email domains', () => {
    expect(isGenericEmailDomain('gmail.com')).toBe(true);
    expect(isGenericEmailDomain('stars.org')).toBe(false);
  });

  it('relates domains by registrable root', () => {
    expect(domainsAreRelated('mail.stars.org', 'stars.org')).toBe(true);
    expect(domainsAreRelated('gostars.org', 'www.gostars.org')).toBe(true);
    expect(domainsAreRelated('stars.org', 'gostars.org')).toBe(false);
  });

  it('returns match when work email domain matches the website', () => {
    const result = evaluateEmailOrgMatch({
      email: 'whitneyv@gostars.org',
      websiteUrl: 'https://www.gostars.org',
    });
    expect(result.kind).toBe('match');
    if (result.kind === 'match') expect(result.via).toBe('website');
  });

  it('returns mismatch when domains differ', () => {
    const result = evaluateEmailOrgMatch({
      email: 'dish@mindlight.studio',
      websiteUrl: 'https://www.gostars.org',
    });
    expect(result.kind).toBe('mismatch');
  });

  it('flags generic personal email domains explicitly', () => {
    const result = evaluateEmailOrgMatch({
      email: 'whitneyv@gmail.com',
      websiteUrl: 'https://www.gostars.org',
    });
    expect(result.kind).toBe('generic');
  });

  it('returns incomplete when no signal is available', () => {
    expect(evaluateEmailOrgMatch({ email: 'whitneyv@gostars.org', websiteUrl: null }).kind).toBe(
      'incomplete',
    );
  });

  it('matches via contact_email when website is unavailable', () => {
    const result = evaluateEmailOrgMatch({
      email: 'whitneyv@gostars.org',
      websiteUrl: null,
      contactEmail: 'info@gostars.org',
    });
    expect(result.kind).toBe('match');
    if (result.kind === 'match') expect(result.via).toBe('contact_email');
  });
});
