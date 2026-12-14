import { describe, expect, it } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS } from '@api';
import {
  clockToMinutes,
  detectBrowserTimezone,
  isIanaTimezone,
  minutesToClock,
  quietWindowSummary,
  timezoneOptions,
  validateNotifyPrefs,
} from './notifyPrefsModel';

describe('notifyPrefsModel', () => {
  it('converts between local midnight minutes and 24-hour clock strings', () => {
    expect(minutesToClock(1320)).toBe('22:00');
    expect(minutesToClock(480)).toBe('08:00');
    expect(minutesToClock(0)).toBe('00:00');
    expect(minutesToClock(1439)).toBe('23:59');
    expect(clockToMinutes('22:00')).toBe(1320);
    expect(clockToMinutes('08:00')).toBe(480);
    expect(clockToMinutes('24:00')).toBeNull();
    expect(clockToMinutes('9:00')).toBeNull();
  });

  it('describes overnight and disabled quiet windows clearly', () => {
    expect(quietWindowSummary({ quietStartMinute: 1320, quietEndMinute: 480 })).toBe(
      'Quiet from 22:00 to 08:00',
    );
    expect(quietWindowSummary({ quietStartMinute: 600, quietEndMinute: 600 })).toBe(
      'No quiet hours',
    );
  });

  it('validates IANA timezones and preserves saved zones in options', () => {
    expect(isIanaTimezone('America/Los_Angeles')).toBe(true);
    expect(isIanaTimezone('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isIanaTimezone('UTC')).toBe(true);
    expect(isIanaTimezone('PST')).toBe(false);
    expect(isIanaTimezone('EST5EDT')).toBe(false);
    expect(isIanaTimezone('Mars/Phobos')).toBe(false);
    expect(isIanaTimezone(detectBrowserTimezone())).toBe(true);

    const opts = timezoneOptions('America/Indiana/Indianapolis', ['UTC', 'PST', 'Mars/Phobos']);
    expect(opts[0]).toBe('America/Indiana/Indianapolis');
    expect(opts).toContain('UTC');
    expect(opts).not.toContain('PST');
    expect(opts).not.toContain('Mars/Phobos');
  });

  it('validates daily cap, quiet minute bounds, and timezone', () => {
    expect(validateNotifyPrefs(PHIL_NOTIFY_PREFS_DEFAULTS)).toBeNull();
    expect(validateNotifyPrefs({ ...PHIL_NOTIFY_PREFS_DEFAULTS, dailyCap: 21 })).toMatch(/0 to 20/);
    expect(validateNotifyPrefs({ ...PHIL_NOTIFY_PREFS_DEFAULTS, dailyCap: -1 })).toMatch(/0 to 20/);
    expect(validateNotifyPrefs({ ...PHIL_NOTIFY_PREFS_DEFAULTS, quietEndMinute: 1440 })).toMatch(
      /00:00 and 23:59/,
    );
    expect(validateNotifyPrefs({ ...PHIL_NOTIFY_PREFS_DEFAULTS, timezone: 'PST' })).toMatch(
      /IANA timezone/,
    );
  });
});
