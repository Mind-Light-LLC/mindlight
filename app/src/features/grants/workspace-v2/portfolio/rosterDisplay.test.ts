import { describe, it, expect } from 'vitest';
import { humanizeRole, rosterDisplayName, initials } from './rosterDisplay';

/**
 * A role slug is a fact about the database; on screen it is a fact about a
 * person. `executive_director` reached the grounding rail as written on
 * 2026-09-24, so the humaniser is pinned here.
 */
describe('humanizeRole', () => {
  it('turns a slug into plain words with one capital', () => {
    expect(humanizeRole('executive_director')).toBe('Executive director');
    expect(humanizeRole('program-manager')).toBe('Program manager');
    expect(humanizeRole('  staff ')).toBe('Staff');
  });

  it('leaves words that are already plain alone, apart from the capital', () => {
    expect(humanizeRole('Director')).toBe('Director');
    expect(humanizeRole('Development Manager')).toBe('Development Manager');
    expect(humanizeRole('board member')).toBe('Board member');
  });

  it('returns an empty string for an empty role', () => {
    expect(humanizeRole('')).toBe('');
    expect(humanizeRole('___')).toBe('');
  });
});

describe('rosterDisplayName and initials', () => {
  it('prefers the joined display name and falls back to Teammate', () => {
    expect(rosterDisplayName({ id: 't1', profiles: { display_name: 'Ada' } } as never)).toBe('Ada');
    expect(rosterDisplayName({ id: 't1' } as never)).toBe('Teammate');
    expect(rosterDisplayName(null)).toBe('Unassigned');
  });

  it('takes first and last initials', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('Ada')).toBe('AD');
  });
});
