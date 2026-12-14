import { describe, it, expect } from 'vitest';

import { getPhilAccess, philCanWrite, philWriteLevel } from './philFeatureAccess';
import { PHIL_FEATURE_ACCESS } from './philManifest.generated';

const VALID_LEVELS = new Set(['auto', 'approve', 'confirm', 'none']);
// Phil must never be able to write the trust score, a rank/tier, or move money.
// "award" here means Phil deciding an award (a score, a rank, a grant it hands
// out). Recording that the ORGANIZATION was awarded a grant by a funder is an
// inbound fact about its own record, not Phil awarding anything, so
// `record_awarded_grant` (a governed write behind confirm) is carved out by
// name. Narrowed 2026-09-05 when the grant-allocation door added that action
// and regenerating the manifest surfaced the collision.
const FORBIDDEN = /score|rank|tier|payout|refund|charge|transfer|award(?!ed_grant\b)|990/i;

describe('philFeatureAccess', () => {
  it('returns a safe deny-all for an unknown feature', () => {
    const access = getPhilAccess('does-not-exist');
    expect(access.read).toBe('scoped');
    expect(access.writes).toEqual([]);
  });

  it('exposes the granted writes for a known feature', () => {
    expect(philWriteLevel('grants', 'grant_draft')).toBe('confirm');
    expect(philWriteLevel('grants', 'grant_submit')).toBe('confirm');
    expect(philWriteLevel('grants', 'not-granted')).toBe('none');
    expect(philWriteLevel('volunteers', 'volunteer-opportunity-create')).toBe('approve');
  });

  it('reports write capability per feature', () => {
    expect(philCanWrite('grants')).toBe(true);
    expect(philCanWrite('verification')).toBe(false);
    expect(philCanWrite('home')).toBe(false);
  });

  it('never grants a score, rank, or money-movement write at any level', () => {
    for (const [feature, entry] of Object.entries(PHIL_FEATURE_ACCESS)) {
      for (const write of entry.writes) {
        expect(FORBIDDEN.test(write.action), `${feature} -> ${write.action}`).toBe(false);
      }
    }
  });

  it('gives every write a valid governance level', () => {
    for (const entry of Object.values(PHIL_FEATURE_ACCESS)) {
      for (const write of entry.writes) {
        expect(VALID_LEVELS.has(write.level)).toBe(true);
      }
    }
  });

  it('keeps Verification and Home read-only (no writes)', () => {
    expect(getPhilAccess('verification').writes).toEqual([]);
    expect(getPhilAccess('home').writes).toEqual([]);
  });
});
