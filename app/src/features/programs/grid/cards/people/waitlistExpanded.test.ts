import { describe, expect, it } from 'vitest';
import { buildWaitlistQueue } from './waitlistExpanded';

describe('waitlistExpanded', () => {
  it('builds an empty waitlist queue when no participants are waitlisted', () => {
    expect(buildWaitlistQueue([], [])).toEqual([]);
  });
});
