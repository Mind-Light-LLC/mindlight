import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserTimeZone,
  orgLocalDate,
  resolveCalendarTimeZone,
  utcDateOnly,
} from './orgLocalDate';

describe('orgLocalDate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the organization timezone when one is given', () => {
    const instant = new Date('2026-12-01T07:30:00Z');
    expect(orgLocalDate(instant, 'America/Los_Angeles')).toBe('2026-11-30');
    expect(orgLocalDate(instant, 'UTC')).toBe('2026-12-01');
    expect(orgLocalDate(instant, 'Pacific/Auckland')).toBe('2026-12-01');
  });

  it('uses the browser timezone when the org timezone is missing or invalid', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...new Intl.DateTimeFormat().resolvedOptions(),
      timeZone: 'Pacific/Auckland',
    });
    const instant = new Date('2026-06-15T14:00:00Z');
    expect(browserTimeZone()).toBe('Pacific/Auckland');
    expect(resolveCalendarTimeZone(null)).toBe('Pacific/Auckland');
    expect(resolveCalendarTimeZone('Not/AZone')).toBe('Pacific/Auckland');
    expect(resolveCalendarTimeZone('   ')).toBe('Pacific/Auckland');
    expect(orgLocalDate(instant)).toBe('2026-06-16');
    expect(orgLocalDate(instant, 'America/Los_Angeles')).toBe('2026-06-15');
  });

  it('does not substitute America/Los_Angeles when the zone is unknown', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...new Intl.DateTimeFormat().resolvedOptions(),
      timeZone: 'Europe/Berlin',
    });
    const instant = new Date('2026-01-15T23:30:00Z');
    expect(orgLocalDate(instant, undefined)).toBe('2026-01-16');
    expect(orgLocalDate(instant, undefined)).not.toBe('2026-01-15');
  });

  it('keeps a UTC calendar day on utcDateOnly', () => {
    expect(utcDateOnly(new Date(Date.UTC(2026, 0, 5)))).toBe('2026-01-05');
  });
});
