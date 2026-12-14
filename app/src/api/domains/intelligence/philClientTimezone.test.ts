import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveClientTimezone } from './philClientTimezone';

describe('resolveClientTimezone', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the trimmed explicit timezone when provided', () => {
    expect(resolveClientTimezone('  America/New_York  ')).toBe('America/New_York');
  });

  it('falls back to Intl.DateTimeFormat().resolvedOptions().timeZone when explicit is omitted', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
      () =>
        ({
          resolvedOptions: () => ({ timeZone: 'America/Los_Angeles' }),
        }) as unknown as Intl.DateTimeFormat,
    );
    expect(resolveClientTimezone()).toBe('America/Los_Angeles');
    expect(resolveClientTimezone('   ')).toBe('America/Los_Angeles');
  });

  it('returns undefined cleanly if Intl.DateTimeFormat throws or yields an empty timezone', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('Intl unavailable');
    });
    expect(resolveClientTimezone()).toBeUndefined();

    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
      () =>
        ({
          resolvedOptions: () => ({ timeZone: '' }),
        }) as unknown as Intl.DateTimeFormat,
    );
    expect(resolveClientTimezone()).toBeUndefined();
  });
});
