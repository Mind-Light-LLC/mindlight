import { describe, expect, it } from 'vitest';

import { isTestAccountEmail } from './isTestAccount';

describe('isTestAccountEmail', () => {
  it('accepts reserved test domains', () => {
    expect(isTestAccountEmail('someone@example.org')).toBe(true);
    expect(isTestAccountEmail('someone@example.com')).toBe(true);
    expect(isTestAccountEmail('dev@app.test')).toBe(true);
    expect(isTestAccountEmail('dev@thing.invalid')).toBe(true);
    expect(isTestAccountEmail('dev@localhost')).toBe(true);
  });

  it('accepts plus-tagged QA addresses on a real domain', () => {
    expect(isTestAccountEmail('qa+test@realorg.com')).toBe(true);
    expect(isTestAccountEmail('release+e2e@realorg.com')).toBe(true);
    expect(isTestAccountEmail('ops+smoke@realorg.com')).toBe(true);
  });

  /**
   * The whole point of the narrowing. Every address here contains the literal
   * substring "test" or "example" and would have bypassed the capability gate
   * under the old `email.includes('test')` check, despite belonging to a real
   * organisation.
   */
  it('rejects real organisations whose address merely contains the letters', () => {
    expect(isTestAccountEmail('info@greatestlakes.org')).toBe(false);
    expect(isTestAccountEmail('contact@testudo.org')).toBe(false);
    expect(isTestAccountEmail('hello@protestants.org')).toBe(false);
    expect(isTestAccountEmail('team@contested.com')).toBe(false);
    expect(isTestAccountEmail('greatest@hits.org')).toBe(false);
    // "example" as part of a longer label is still a real domain.
    expect(isTestAccountEmail('press@exampleworks.com')).toBe(false);
  });

  it('rejects ordinary addresses and malformed input', () => {
    expect(isTestAccountEmail('director@riverside.org')).toBe(false);
    expect(isTestAccountEmail('phil-smoke@mindlight.studio')).toBe(false);
    expect(isTestAccountEmail('')).toBe(false);
    expect(isTestAccountEmail(null)).toBe(false);
    expect(isTestAccountEmail(undefined)).toBe(false);
    expect(isTestAccountEmail('no-at-sign')).toBe(false);
    expect(isTestAccountEmail('@example.org')).toBe(false);
    expect(isTestAccountEmail('trailing@')).toBe(false);
  });
});
