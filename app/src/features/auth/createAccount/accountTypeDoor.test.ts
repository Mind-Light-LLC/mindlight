import { describe, it, expect } from 'vitest';
import {
  ACCOUNT_TYPE_DOORS,
  isAccountTypeDoor,
  getAccountTypeDoorMeta,
  resolveDoorDestination,
  doorToAccountIntent,
  type AccountTypeDoor,
} from './accountTypeDoor';

const ALL_DOORS: AccountTypeDoor[] = ['donor', 'funder', 'nonprofit'];

describe('accountTypeDoor', () => {
  it('exposes exactly the three doors, in donor/funder/nonprofit order', () => {
    expect(ACCOUNT_TYPE_DOORS.map((entry) => entry.door)).toEqual(ALL_DOORS);
  });

  it('has non-empty copy with no em dashes', () => {
    for (const meta of ACCOUNT_TYPE_DOORS) {
      expect(meta.title.length).toBeGreaterThan(0);
      expect(meta.blurb.length).toBeGreaterThan(0);
      expect(meta.cta.length).toBeGreaterThan(0);
      expect(`${meta.title}${meta.blurb}${meta.cta}`).not.toContain('—');
    }
  });

  it('guards account-type-door values', () => {
    expect(isAccountTypeDoor('donor')).toBe(true);
    expect(isAccountTypeDoor('funder')).toBe(true);
    expect(isAccountTypeDoor('nonprofit')).toBe(true);
    expect(isAccountTypeDoor('admin')).toBe(false);
    expect(isAccountTypeDoor('')).toBe(false);
    expect(isAccountTypeDoor(null)).toBe(false);
    expect(isAccountTypeDoor(42)).toBe(false);
  });

  it('resolves the post-selection destination per door', () => {
    expect(resolveDoorDestination('donor')).toBe('/map');
    expect(resolveDoorDestination('funder')).toBe('/funder');
    expect(resolveDoorDestination('nonprofit')).toBeNull();
  });

  it('maps each door to its account_intent value', () => {
    ALL_DOORS.forEach((door) => {
      expect(doorToAccountIntent(door)).toBe(door);
    });
  });

  it('returns metadata for every door and throws on drift', () => {
    for (const meta of ACCOUNT_TYPE_DOORS) {
      expect(getAccountTypeDoorMeta(meta.door)).toEqual(meta);
    }
    expect(() => getAccountTypeDoorMeta('ghost' as AccountTypeDoor)).toThrow();
  });
});
