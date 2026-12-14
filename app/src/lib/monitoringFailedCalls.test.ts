// @vitest-environment jsdom
// The route tag is read from the browser location, which only jsdom provides.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  correlationHeaders,
  enrichMonitoringEvent,
  getMonitoringRelease,
  latestCorrelationId,
  newCorrelationId,
  recentFailedCalls,
  recordFailedCall,
  resetFailedCallsForTests,
} from './monitoringFailedCalls';

type ReleaseCarrier = { SENTRY_RELEASE?: { id?: unknown } };
const carrier = globalThis as ReleaseCarrier;

const entry = (n: number) => ({
  functionName: `fn-${n}`,
  status: 500,
  correlationId: `id-${n}`,
  at: new Date(n * 1000).toISOString(),
});

describe('monitoringFailedCalls', () => {
  beforeEach(() => resetFailedCallsForTests());
  afterEach(() => {
    delete carrier.SENTRY_RELEASE;
  });

  it('issues distinct ids and a header for each', () => {
    const a = newCorrelationId();
    const b = newCorrelationId();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThan(8);
    // The edge CORS lists allow the header since T427 deployed (2026-09-18), so
    // the id rides on the request and the edge event carries the same key.
    expect(correlationHeaders(a)).toEqual({ 'x-correlation-id': a });
  });

  it('keeps the newest ten, newest first', () => {
    for (let n = 1; n <= 12; n += 1) recordFailedCall(entry(n));
    const recent = recentFailedCalls();
    expect(recent).toHaveLength(10);
    expect(recent[0].correlationId).toBe('id-12');
    expect(recent[9].correlationId).toBe('id-3');
    expect(latestCorrelationId()).toBe('id-12');
  });

  it('reports no latest id when nothing has failed', () => {
    expect(latestCorrelationId()).toBeNull();
    expect(recentFailedCalls()).toEqual([]);
  });

  it('falls back to dev when the build injected no release', () => {
    expect(getMonitoringRelease()).toBe('dev');
    carrier.SENTRY_RELEASE = { id: '' };
    expect(getMonitoringRelease()).toBe('dev');
    carrier.SENTRY_RELEASE = { id: 'abc123' };
    expect(getMonitoringRelease()).toBe('abc123');
  });

  it('enriches an event with the latest id, the route, and the buffer', () => {
    recordFailedCall(entry(1));
    recordFailedCall(entry(2));
    const out = enrichMonitoringEvent({ tags: { existing: 'kept' }, extra: { a: 1 } });
    expect(out.tags?.existing).toBe('kept');
    expect(out.tags?.correlation_id).toBe('id-2');
    expect(typeof out.tags?.route).toBe('string');
    expect(out.extra?.a).toBe(1);
    expect(out.extra?.recent_failed_calls).toEqual([entry(2), entry(1)]);
  });

  it('adds no correlation tag or buffer when nothing has failed', () => {
    const out = enrichMonitoringEvent({});
    expect(out.tags?.correlation_id).toBeUndefined();
    expect(out.extra?.recent_failed_calls).toBeUndefined();
  });
});
