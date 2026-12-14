import { describe, expect, it } from 'vitest';
import { readStoredFrom, staleEditRefusal, STALE_REFUSAL } from './staleFrom';

/** The client half of the stale check: what the approver saw vs what the row holds now. */

const ok = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

describe('readStoredFrom', () => {
  it('reads scalar values from an ok read', () => {
    expect(readStoredFrom(ok({ status: 'active', count: 2, flag: true, empty: null }))).toEqual({
      status: 'active',
      count: 2,
      flag: true,
      empty: null,
    });
  });

  it('treats a failed, missing, malformed or empty read as nothing stored', () => {
    expect(readStoredFrom({ __from: { read: 'failed' } })).toBeNull();
    expect(readStoredFrom({})).toBeNull();
    expect(readStoredFrom({ __from: ['x'] })).toBeNull();
    expect(readStoredFrom({ __from: { read: 'ok', values: { nested: { a: 1 } } } })).toBeNull();
  });
});

describe('staleEditRefusal', () => {
  const columns = { status: 'status', tagline: 'tagline' };

  it('passes when every edited key still holds the stored value', () => {
    expect(
      staleEditRefusal(ok({ status: 'open' }), ['status'], { status: 'open' }, columns),
    ).toBeNull();
  });

  it('refuses when an edited key moved, or is missing from the live row', () => {
    expect(staleEditRefusal(ok({ status: 'open' }), ['status'], { status: 'done' }, columns)).toBe(
      STALE_REFUSAL,
    );
    expect(staleEditRefusal(ok({ status: 'open' }), ['status'], {}, columns)).toBe(STALE_REFUSAL);
  });

  it('ignores a change to a field this edit does not write', () => {
    const payload = ok({ status: 'open', tagline: 'old' });
    expect(
      staleEditRefusal(payload, ['status'], { status: 'open', tagline: 'new' }, columns),
    ).toBeNull();
  });

  it('never compares when nothing was stored', () => {
    expect(staleEditRefusal({}, ['status'], { status: 'done' }, columns)).toBeNull();
  });
});
