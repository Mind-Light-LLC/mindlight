import { describe, expect, it, vi } from 'vitest';

/**
 * The stale check and payload helpers behind Phil's donor edits. The stale
 * check mirrors the Edge `staleCheck.ts`: it fails closed, never compares a
 * failed or malformed stage read, and refuses any stored value that moved.
 */

vi.mock('../../../../client', () => ({
  api: {
    supabase: {
      from: () => ({}),
      auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } } })) },
    },
  },
}));

import { api } from '../../../../client';
import {
  STALE_REFUSAL,
  archiveValue,
  bool,
  created,
  currentUserId,
  differs,
  done,
  liveValues,
  num,
  oneChanged,
  refuse,
  settle,
  staleRefusal,
  storedFrom,
  str,
  textPatch,
} from './editKit';

describe('editKit stale check', () => {
  it('reads only a well-formed ok stage read', () => {
    expect(storedFrom({})).toBeNull();
    expect(storedFrom({ __from: { read: 'failed' } })).toBeNull();
    expect(storedFrom({ __from: { read: 'ok', values: [] } })).toBeNull();
    expect(storedFrom({ __from: { read: 'ok', values: { a: { nested: 1 } } } })).toBeNull();
    expect(storedFrom({ __from: { read: 'ok', values: { a: 1, b: null } } })).toEqual({
      a: 1,
      b: null,
    });
  });

  it('refuses a moved value, a missing key, and passes a match or no from', () => {
    const payload = { __from: { read: 'ok', values: { status: 'active' } } };
    expect(staleRefusal(payload, { status: 'active' })).toBeNull();
    expect(staleRefusal(payload, { status: 'cancelled' })).toBe(STALE_REFUSAL);
    expect(staleRefusal(payload, {})).toBe(STALE_REFUSAL);
    expect(staleRefusal({ __from: { read: 'failed' } }, { status: 'x' })).toBeNull();
  });
});

describe('editKit helpers', () => {
  it('narrows payload values', () => {
    expect(str({ a: '  x ' }, 'a')).toBe('x');
    expect(str({ a: '   ' }, 'a')).toBeNull();
    expect(str({ a: 3 }, 'a')).toBeNull();
    expect(num({ a: '12.5' }, 'a')).toBe(12.5);
    expect(num({ a: 'nope' }, 'a')).toBeNull();
    expect(bool({ a: true }, 'a')).toBe(true);
    expect(bool({ a: 'true' }, 'a')).toBeNull();
    expect(refuse('no')).toEqual({ success: false, data: null, message: 'no' });
    expect(done('yes', { id: 1 })).toEqual({ success: true, data: { id: 1 }, message: 'yes' });
  });

  it('reads one row by arg key, and nothing for zero, many, or non-scalar', () => {
    const map = { thanked: 'thanked_at' };
    expect(liveValues({ data: [{ thanked_at: null }], error: null }, map)).toEqual({
      thanked: null,
    });
    expect(liveValues({ data: [], error: null }, map)).toBeNull();
    expect(liveValues({ data: [{}, {}], error: null }, map)).toBeNull();
    expect(liveValues({ data: [{ thanked_at: { x: 1 } }], error: null }, map)).toBeNull();
    expect(liveValues({ data: null, error: { message: 'x' } }, map)).toBeNull();
  });

  it('counts an update as done only when exactly one row changed', () => {
    expect(oneChanged({ data: [{ id: 'a' }], error: null })).toEqual({ ok: true, message: null });
    expect(oneChanged({ data: [], error: null }).ok).toBe(false);
    expect(oneChanged({ data: null, error: { message: 'denied' } })).toEqual({
      ok: false,
      message: 'denied',
    });
  });

  it('patches only present text and spots a real change', () => {
    expect(textPatch({}, 'fund')).toBeUndefined();
    expect(textPatch({ fund: '' }, 'fund')).toBeNull();
    expect(textPatch({ fund: ' B ' }, 'fund')).toBe('B');
    const map = { name: 'name', archived: 'deleted_at' };
    expect(differs({ name: 'A' }, { name: 'A', archived: null }, map)).toBe(false);
    expect(differs({ name: 'B' }, { name: 'A', archived: null }, map)).toBe(true);
    expect(differs({ deleted_at: 'x' }, { name: 'A', archived: null }, map)).toBe(true);
    expect(differs({ other: 1 }, { name: 'A' }, map)).toBe(true);
  });

  it('turns a create result into a refusal or done with the new id', () => {
    expect(created({ data: { id: 'n1' }, error: null }, 'add it', 'Added.')).toEqual({
      success: true,
      data: { id: 'n1' },
      message: 'Added.',
    });
    expect(created({ data: null, error: { message: 'denied' } }, 'add it', 'Added.').message).toBe(
      'Could not add it: denied',
    );
    expect(created({ data: null, error: null }, 'add it', 'Added.').success).toBe(false);
  });

  it('turns a thrown query into an error result', async () => {
    const thrown = await settle(Promise.reject(new Error('offline')));
    expect(thrown.error?.message).toBe('offline');
  });

  it('maps archived to deleted_at, keeping an existing stamp', () => {
    expect(archiveValue({}, null)).toBeUndefined();
    expect(archiveValue({ archived: false }, '2026-01-01T00:00:00Z')).toBeNull();
    expect(archiveValue({ archived: true }, '2026-01-01T00:00:00Z')).toBe('2026-01-01T00:00:00Z');
    expect(typeof archiveValue({ archived: true }, null)).toBe('string');
  });

  it('reads the signed-in user, and null when auth fails', async () => {
    expect(await currentUserId()).toBe('user-1');
    vi.mocked(api.supabase.auth.getUser).mockRejectedValueOnce(new Error('no session'));
    expect(await currentUserId()).toBeNull();
  });
});
