import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./entityCreation', () => ({ getCurrentUserId: vi.fn() }));

import { getCurrentUserId } from './entityCreation';
import {
  currentUserOr,
  missingInput,
  optEmbed,
  parseOne,
  parseRows,
  readOne,
  readRows,
  reqNum,
  reqStr,
  roomFailureFrom,
  roomReadOf,
  ROOM_STALE_AFTER_MS,
} from './roomRead';

const userId = vi.mocked(getCurrentUserId);
const NOW = new Date('2026-11-18T12:00:00.000Z');
const FRESH = new Date(NOW.getTime() - 1000).toISOString();
const OLD = new Date(NOW.getTime() - ROOM_STALE_AFTER_MS - 1000).toISOString();
const failure = { code: 'database' as const, message: 'Down.' };

describe('roomReadOf', () => {
  it('is loading before the first answer', () => {
    expect(roomReadOf({ loading: true, data: null, error: null, fetchedAt: null }).state).toBe(
      'loading',
    );
  });

  it('is failed when the first answer is an error', () => {
    const read = roomReadOf({ loading: false, data: null, error: failure, fetchedAt: null });
    expect(read).toEqual({ state: 'failed', data: null, error: failure, fetchedAt: null });
  });

  it('is empty for a fresh empty list, and ready for a fresh list with rows', () => {
    const base = { loading: false, error: null, fetchedAt: FRESH, now: NOW };
    expect(roomReadOf({ ...base, data: [] }).state).toBe('empty');
    expect(roomReadOf({ ...base, data: [1] }).state).toBe('ready');
  });

  it('uses the caller emptiness rule for objects', () => {
    const read = roomReadOf({
      loading: false,
      data: { total: 0 },
      error: null,
      fetchedAt: FRESH,
      now: NOW,
      isEmpty: (d) => d.total === 0,
    });
    expect(read.state).toBe('empty');
  });

  it('is stale when data is older than the window, even while refetching', () => {
    const read = roomReadOf({ loading: true, data: [1], error: null, fetchedAt: OLD, now: NOW });
    expect(read.state).toBe('stale');
    expect(read.data).toEqual([1]);
  });

  it('is stale, keeping the data and the error, when a refetch over good data fails', () => {
    const read = roomReadOf({
      loading: false,
      data: [1],
      error: failure,
      fetchedAt: FRESH,
      now: NOW,
    });
    expect(read).toEqual({ state: 'stale', data: [1], error: failure, fetchedAt: FRESH });
  });

  it('treats data with no fetch time as stale', () => {
    expect(roomReadOf({ loading: false, data: [1], error: null, fetchedAt: null }).state).toBe(
      'stale',
    );
  });
});

describe('roomFailureFrom', () => {
  it.each([
    ['42P01', 'not_available'],
    ['PGRST205', 'not_available'],
    ['42501', 'forbidden'],
    ['PGRST116', 'not_found'],
    ['23505', 'conflict'],
    ['XX000', 'database'],
  ])('maps %s to %s', (code, expected) => {
    expect(roomFailureFrom({ code, message: 'x' }, 'Households').code).toBe(expected);
  });

  it('maps the proof lock refusal to proof_locked with the guard sentence', () => {
    const error = roomFailureFrom(
      {
        code: '23514',
        message:
          'assistance_requests: approval needs an approved, unexpired eligibility receipt for this household',
      },
      'The request',
    );
    expect(error).toEqual({
      code: 'proof_locked',
      message: 'Approval needs an approved, unexpired eligibility receipt for this household.',
    });
  });

  it('passes an approver refusal through as forbidden', () => {
    const error = roomFailureFrom(
      { code: '42501', message: 'eligibility_receipts: only an approver can approve eligibility' },
      'The receipt',
    );
    expect(error.message).toBe('Only an approver can approve eligibility.');
  });

  it('survives a non-object error', () => {
    expect(roomFailureFrom('boom', 'Households').code).toBe('database');
  });
});

describe('row readers', () => {
  const parse = (row: Record<string, unknown>) => ({ id: reqStr(row, 'id') });

  it('refuses a list with one bad row', () => {
    expect(parseRows([{ id: 'a' }, { id: 7 }], parse)).toBeNull();
    expect(parseRows('nope', parse)).toBeNull();
    expect(parseRows([{ id: 'a' }], parse)).toEqual([{ id: 'a' }]);
  });

  it('reads a to-one embed as an object, a one-item array or null', () => {
    expect(optEmbed({ e: { a: 1 } }, 'e')).toEqual({ a: 1 });
    expect(optEmbed({ e: [{ a: 1 }] }, 'e')).toEqual({ a: 1 });
    expect(optEmbed({ e: null }, 'e')).toBeNull();
    expect(parseOne({ e: [{}, {}] }, (row) => optEmbed(row, 'e'))).toBeNull();
  });

  it('reads numbers, including Postgres numeric strings', () => {
    expect(reqNum({ n: '42.50' }, 'n')).toBe(42.5);
    expect(parseOne({ n: null }, (row) => reqNum(row, 'n'))).toBeNull();
    expect(parseOne({ n: 'x' }, (row) => reqNum(row, 'n'))).toBeNull();
  });

  it('rethrows an error that is not a shape refusal', () => {
    expect(() =>
      parseOne({}, () => {
        throw new TypeError('bug');
      }),
    ).toThrow('bug');
  });
});

describe('readRows and readOne', () => {
  const parse = (row: Record<string, unknown>) => reqStr(row, 'id');

  it('returns parsed rows, and an empty list for no data', async () => {
    expect(
      await readRows('X', Promise.resolve({ data: [{ id: 'a' }], error: null }), parse),
    ).toEqual({ data: ['a'], error: null });
    expect((await readRows('X', Promise.resolve({ data: null, error: null }), parse)).data).toEqual(
      [],
    );
  });

  it('maps errors and refuses bad shapes', async () => {
    const failed = await readRows(
      'X',
      Promise.resolve({ data: [], error: { code: '42501' } }),
      parse,
    );
    expect(failed.error?.code).toBe('forbidden');
    const bad = await readRows('X', Promise.resolve({ data: [{}], error: null }), parse);
    expect(bad.error?.code).toBe('unexpected_shape');
  });

  it('reads one row, not_found for none', async () => {
    expect(
      (await readOne('X', Promise.resolve({ data: { id: 'a' }, error: null }), parse)).data,
    ).toBe('a');
    expect(
      (await readOne('X', Promise.resolve({ data: null, error: null }), parse)).error?.code,
    ).toBe('not_found');
  });
});

describe('input and user guards', () => {
  beforeEach(() => userId.mockReset());

  it('names the first blank input', () => {
    expect(missingInput({ household: ' ' })?.error).toEqual({
      code: 'invalid_input',
      message: 'A household is required.',
    });
    expect(missingInput({ household: 'h1' })).toBeNull();
  });

  it('returns the signed-in user, or forbidden when signed out', async () => {
    userId.mockResolvedValueOnce('u1');
    expect(await currentUserOr()).toEqual({ userId: 'u1' });
    userId.mockResolvedValueOnce(null);
    const out = await currentUserOr();
    expect('fail' in out && out.fail.error?.code).toBe('forbidden');
  });
});
