import { describe, expect, it } from 'vitest';
import { shouldOpenOrgRecord } from './shouldOpenOrgRecord';

describe('shouldOpenOrgRecord', () => {
  it('opens the record when the Trail is empty, even on a later visit', () => {
    expect(
      shouldOpenOrgRecord({ trailEmpty: true, freshlyOnboarded: false, hasSeenRecord: true }),
    ).toBe(true);
  });

  it('opens the record on the first session even when 990 programs already exist', () => {
    expect(
      shouldOpenOrgRecord({ trailEmpty: false, freshlyOnboarded: true, hasSeenRecord: false }),
    ).toBe(true);
  });

  it('does not reopen the record for an inhabited org after the first paint', () => {
    expect(
      shouldOpenOrgRecord({ trailEmpty: false, freshlyOnboarded: true, hasSeenRecord: true }),
    ).toBe(false);
  });

  it('keeps Today for an established org that never hit concierge', () => {
    expect(
      shouldOpenOrgRecord({ trailEmpty: false, freshlyOnboarded: false, hasSeenRecord: false }),
    ).toBe(false);
  });
});

describe('walkthroughPending', () => {
  it('stands the record down while the first-run walkthrough owns the session', () => {
    // Founder direction 2026-08-24: a new organization lands on its workspace
    // home and is welcomed there. Both surfaces answer "what is here on day
    // one", so they must never both take the page.
    expect(
      shouldOpenOrgRecord({
        trailEmpty: true,
        freshlyOnboarded: true,
        hasSeenRecord: false,
        walkthroughPending: true,
      }),
    ).toBe(false);
  });

  it('resumes the old rules once the tour is finished or skipped', () => {
    expect(
      shouldOpenOrgRecord({
        trailEmpty: true,
        freshlyOnboarded: true,
        hasSeenRecord: false,
        walkthroughPending: false,
      }),
    ).toBe(true);
  });
});
