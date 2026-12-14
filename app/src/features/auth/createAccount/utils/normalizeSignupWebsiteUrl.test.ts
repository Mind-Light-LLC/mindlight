import { describe, it, expect } from 'vitest';
import { normalizeSignupWebsiteUrl } from './normalizeSignupWebsiteUrl';

describe('normalizeSignupWebsiteUrl', () => {
  it('returns null for empty input', () => {
    expect(normalizeSignupWebsiteUrl('')).toBeNull();
    expect(normalizeSignupWebsiteUrl('   ')).toBeNull();
  });

  it('adds https when scheme omitted', () => {
    expect(normalizeSignupWebsiteUrl('example.org')).toBe('https://example.org');
    expect(normalizeSignupWebsiteUrl('www.example.org/about')).toBe(
      'https://www.example.org/about',
    );
  });

  it('preserves existing scheme', () => {
    expect(normalizeSignupWebsiteUrl('http://example.org')).toBe('http://example.org');
  });

  it('returns null for invalid hostnames', () => {
    expect(normalizeSignupWebsiteUrl('not-a-url')).toBeNull();
  });
});
