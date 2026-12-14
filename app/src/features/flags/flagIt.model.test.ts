import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordFailedCall, resetFailedCallsForTests } from '@lib/monitoringFailedCalls';
import { FAILED_CALLS_KEPT, collectEvidence } from './evidence';
import { hasFlagItHost, openFlagIt, subscribeFlagIt } from './flagItBus';
import { STATUS_LABELS, formatWhen, othersLine, severityLabel } from './flagModel';
import { openFlagTrail, subscribeFlagTrail } from './FlagTrailPane';

describe('flagItBus', () => {
  it('round-trips a detail from openFlagIt to a subscriber, and unsubscribes', () => {
    const seen = vi.fn();
    const off = subscribeFlagIt(seen);
    openFlagIt({ source: 'error_card', evidence: { sentry_event_id: 'evt-1' } });
    expect(seen).toHaveBeenCalledWith({
      source: 'error_card',
      evidence: { sentry_event_id: 'evt-1' },
    });
    off();
    openFlagIt({ source: 'manual' });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('reports a host only while one is subscribed; a second unsubscribe is a no-op', () => {
    expect(hasFlagItHost()).toBe(false);
    const off = subscribeFlagIt(() => undefined);
    expect(hasFlagItHost()).toBe(true);
    off();
    off();
    expect(hasFlagItHost()).toBe(false);
  });
});

describe('collectEvidence', () => {
  beforeEach(() => {
    resetFailedCallsForTests();
    window.history.replaceState({}, '', '/dashboard');
  });

  it('scrubs an email out of the error text and keeps only its first line', () => {
    const ev = collectEvidence({
      error: 'Could not save priya@riverbend.org as owner\n    at GrantCard (grants.tsx:12)',
      sentry_event_id: 'evt-9',
    });
    expect(ev.error).toBe('Could not save [redacted] as owner');
    expect(ev.sentry_event_id).toBe('evt-9');
  });

  it('trims the failed calls to the last five, newest first, as functionName, status, at', () => {
    for (let i = 0; i < 8; i += 1) {
      recordFailedCall({
        functionName: `fn-${i}`,
        status: i % 2 ? 500 : undefined,
        correlationId: `corr-${i}`,
        at: `2026-09-17T00:0${i}:00Z`,
      });
    }
    const ev = collectEvidence();
    expect(ev.recent_failed_calls).toHaveLength(FAILED_CALLS_KEPT);
    expect(ev.recent_failed_calls[0]).toEqual({
      functionName: 'fn-7',
      status: 500,
      at: '2026-09-17T00:07:00Z',
    });
    expect(ev.recent_failed_calls[1].status).toBeNull();
    expect(ev.correlation_id).toBe('corr-7');
  });

  it('reads the route from the window and the release from the build', () => {
    const ev = collectEvidence();
    expect(ev).toMatchObject({
      route: '/dashboard',
      release: 'dev',
      correlation_id: null,
      error: null,
    });
    expect(ev.viewport).toMatch(/^\d+x\d+$/);
    expect(ev.recent_failed_calls).toEqual([]);
  });
});

describe('the trail words', () => {
  it('maps exactly the eight statuses to the reporter labels of section 5', () => {
    expect(STATUS_LABELS).toEqual({
      received: 'Received',
      seen: 'We can see it',
      fixing: 'Being fixed',
      on_the_way: 'On the way',
      live: 'Live',
      confirmed: 'Confirmed',
      reopened: 'Reopened',
      quiet_closed: 'Closed quietly',
    });
    expect(Object.keys(STATUS_LABELS)).toHaveLength(8);
  });

  it('says the severity in the reporter words, and the code itself for one it does not know', () => {
    expect(severityLabel('stuck')).toBe("I'm stuck");
    expect(severityLabel('workaround')).toBe('I can work around it');
    expect(severityLabel('small')).toBe('Small thing');
    expect(severityLabel('idea')).toBe('An idea');
    expect(severityLabel('urgent' as unknown as 'stuck')).toBe('urgent');
  });

  it('counts the other organizations without the reporter own, and hides the line at zero', () => {
    expect(othersLine(null)).toBeNull();
    expect(othersLine({ report_count: 2, org_count: 1, status: 'open' })).toBeNull();
    expect(othersLine({ report_count: 0, org_count: 0, status: 'open' })).toBeNull();
    expect(othersLine({ report_count: 3, org_count: 2, status: 'open' })).toBe(
      'Also seen by 1 other organization',
    );
    expect(othersLine({ report_count: 9, org_count: 4, status: 'live' })).toBe(
      'Also seen by 3 other organizations',
    );
  });

  it('prints a readable time and nothing for an unreadable one', () => {
    // ICU 72+ puts U+202F before the day period on some Node builds; the
    // pinned v22.22.2 prints a space. Either is the same words.
    expect(formatWhen('2026-09-17T10:05:00Z')).toMatch(/^Sep 1[78], \d{1,2}:\d{2}[ \u202f][AP]M$/);
    expect(formatWhen('not a date')).toBe('');
  });
});

describe('the Your flags door', () => {
  it('round-trips openFlagTrail to a subscriber, and unsubscribes', () => {
    const seen = vi.fn();
    const off = subscribeFlagTrail(seen);
    openFlagTrail();
    expect(seen).toHaveBeenCalledTimes(1);
    off();
    openFlagTrail();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
