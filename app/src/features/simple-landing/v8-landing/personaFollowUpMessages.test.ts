import { describe, expect, it } from 'vitest';
import { FOLLOW_UP_MESSAGES_BY_ROLE } from './personaFollowUpMessages';
import type { AudienceRoleKey } from './positionPersonasData';

const ALL_ROLES: readonly AudienceRoleKey[] = [
  'staff',
  'board',
  'foundations',
  'corporate',
  'donors_volunteers',
  'beneficiaries',
];

describe('FOLLOW_UP_MESSAGES_BY_ROLE', () => {
  it('provides a photo attachment, Read timestamp, and follow-up turns for every discipline', () => {
    for (const role of ALL_ROLES) {
      const msgs = FOLLOW_UP_MESSAGES_BY_ROLE[role];
      expect(msgs.length).toBeGreaterThanOrEqual(4);
      expect(msgs.some((m) => Boolean(m.photo))).toBe(true);
      expect(msgs.some((m) => Boolean(m.readTime?.startsWith('Read ')))).toBe(true);
    }
  });
});
