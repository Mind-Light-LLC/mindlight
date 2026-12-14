import { describe, expect, it } from 'vitest';
import { deriveHomeLanding } from './homeLanding';

describe('deriveHomeLanding', () => {
  it('loading wins over everything (no import-first flash)', () => {
    expect(deriveHomeLanding({ loading: true, error: false, isEmpty: true })).toBe('loading');
    expect(deriveHomeLanding({ loading: true, error: true, isEmpty: false })).toBe('loading');
  });

  it('error beats empty so the Retry affordance stays reachable', () => {
    expect(deriveHomeLanding({ loading: false, error: true, isEmpty: true })).toBe('error');
    expect(deriveHomeLanding({ loading: false, error: true, isEmpty: false })).toBe('error');
  });

  it('empty org now lands on the spine (command center with honest empty states)', () => {
    expect(deriveHomeLanding({ loading: false, error: false, isEmpty: true })).toBe('spine');
  });

  it('org with data lands on the spine', () => {
    expect(deriveHomeLanding({ loading: false, error: false, isEmpty: false })).toBe('spine');
  });

  it('opens the Org Record when the first-session rule says so, after loading', () => {
    expect(
      deriveHomeLanding({ loading: false, error: false, isEmpty: true, openOrgRecord: true }),
    ).toBe('org-record');
  });

  it('loading still wins over the Org Record so the Trail cannot flash empty', () => {
    expect(
      deriveHomeLanding({ loading: true, error: false, isEmpty: true, openOrgRecord: true }),
    ).toBe('loading');
  });
});
