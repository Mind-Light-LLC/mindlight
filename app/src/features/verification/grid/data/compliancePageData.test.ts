import { describe, expect, it } from 'vitest';
import {
  currentFacts,
  identityOf,
  isOrgVerified,
  obligationsRead,
  readOf,
} from './compliancePageData';
import { compliancePageFixture, fixtureFact } from './compliancePageFixture';

describe('compliance page data folds', () => {
  it('puts a failure before loading, and loading before ready', () => {
    expect(readOf(true, 'Network down')).toEqual({ state: 'failed', error: 'Network down' });
    expect(readOf(true, null)).toEqual({ state: 'loading', error: null });
    expect(readOf(false, null)).toEqual({ state: 'ready', error: null });
  });

  it('fails the engine read when there was no organization to check', () => {
    const { posture } = compliancePageFixture();
    expect(obligationsRead(true, null).state).toBe('loading');
    expect(obligationsRead(false, posture).state).toBe('ready');
    expect(obligationsRead(false, null)).toEqual({
      state: 'failed',
      error: 'No organization is open.',
    });
  });

  it('counts only an IRS-confirmed status as verified', () => {
    expect(isOrgVerified('document_verified')).toBe(true);
    expect(isOrgVerified('fully_verified')).toBe(true);
    for (const status of ['phone_verified', 'unverified', 'in_review', '', null, undefined]) {
      expect(isOrgVerified(status)).toBe(false);
    }
  });

  it('derives who is acting as the Identity tab does', () => {
    const user = { email: 'ana@example.org', email_confirmed_at: '2026-10-01T00:00:00Z' };
    expect(identityOf(user, { phone_number: '555-0100', phone_verified_at: null })).toEqual({
      email: 'ana@example.org',
      emailVerified: true,
      phone: '555-0100',
      phoneVerified: false,
    });
    expect(identityOf(null, { email: 'profile@example.org' })).toEqual({
      email: 'profile@example.org',
      emailVerified: false,
      phone: null,
      phoneVerified: false,
    });
  });

  it('keeps the newest open row for a key and leaves history out', () => {
    const closed = fixtureFact('identity.legal_form', 'old', { id: 'a', valid_to: '2026-02-01' });
    const newest = fixtureFact('identity.legal_form', 'new', { id: 'b' });
    const older = fixtureFact('identity.legal_form', 'older', { id: 'c' });
    const facts = currentFacts([closed, newest, older]);
    expect(facts.get('identity.legal_form')?.id).toBe('b');
    expect(currentFacts([closed]).size).toBe(0);
  });
});
