import { afterEach, describe, expect, it } from 'vitest';
import { hasSeenOrgRecord, markOrgRecordSeen } from './orgRecordSeen';

describe('orgRecordSeen', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('starts unseen and marks seen per nonprofit', () => {
    expect(hasSeenOrgRecord('org-a')).toBe(false);
    markOrgRecordSeen('org-a');
    expect(hasSeenOrgRecord('org-a')).toBe(true);
    expect(hasSeenOrgRecord('org-b')).toBe(false);
  });

  it('fails closed when storage throws', () => {
    const proto = Object.getPrototypeOf(window.localStorage) as Storage;
    const original = proto.getItem;
    proto.getItem = () => {
      throw new Error('blocked');
    };
    try {
      expect(hasSeenOrgRecord('org-a')).toBe(false);
    } finally {
      proto.getItem = original;
    }
  });
});
