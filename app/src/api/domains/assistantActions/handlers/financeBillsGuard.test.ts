import { describe, expect, it } from 'vitest';
import {
  NEEDS_APPROVAL,
  STALE_REFUSAL,
  centsArg,
  dateArg,
  dollars,
  idArg,
  isApprovedRun,
  readStagedValues,
  refuse,
  staleRefusal,
  textArg,
  todayIso,
} from './financeBillsGuard';

const ID = '11111111-2222-3333-4444-555555555555';
const from = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

describe('isApprovedRun', () => {
  it('is true only for executeImmediately exactly true', () => {
    expect(isApprovedRun({ executeImmediately: true })).toBe(true);
    expect(isApprovedRun({ executeImmediately: 'true' })).toBe(false);
    expect(isApprovedRun({ executeImmediately: 1 })).toBe(false);
    expect(isApprovedRun({})).toBe(false);
  });

  it('refuse carries the message and no data', () => {
    expect(refuse(NEEDS_APPROVAL)).toEqual({ success: false, data: null, message: NEEDS_APPROVAL });
  });
});

describe('readStagedValues', () => {
  it('reads scalar values from a successful stage-time read', () => {
    expect(
      readStagedValues(from({ status: 'pending', approval_revision: 3, notes: null })),
    ).toEqual({ status: 'pending', approval_revision: 3, notes: null });
  });

  it('treats a failed, absent or malformed read as nothing to compare', () => {
    expect(readStagedValues({ __from: { read: 'failed' } })).toBeNull();
    expect(readStagedValues({})).toBeNull();
    expect(readStagedValues({ __from: 'ok' })).toBeNull();
    expect(readStagedValues({ __from: [] })).toBeNull();
    expect(readStagedValues({ __from: { read: 'ok', values: [] } })).toBeNull();
    expect(readStagedValues(from({ nested: { a: 1 } }))).toBeNull();
  });
});

describe('staleRefusal', () => {
  const columns = { amount_cents: 'amount', status: 'status' };
  const live = { amount: 120000, status: 'pending' };

  it('passes when every stored value still matches the live row', () => {
    expect(
      staleRefusal(from({ amount_cents: 120000, status: 'pending' }), live, columns),
    ).toBeNull();
  });

  it('refuses when a stored value moved', () => {
    expect(staleRefusal(from({ status: 'approved' }), live, columns)).toBe(STALE_REFUSAL);
  });

  it('fails closed on a key with no column or a column the row lacks', () => {
    expect(staleRefusal(from({ mystery: 1 }), live, columns)).toBe(STALE_REFUSAL);
    expect(staleRefusal(from({ status: 'pending' }), { amount: 1 }, columns)).toBe(STALE_REFUSAL);
  });

  it('never refuses when nothing was read at stage time', () => {
    expect(staleRefusal({ __from: { read: 'failed' } }, live, columns)).toBeNull();
    expect(staleRefusal({}, live, columns)).toBeNull();
  });
});

describe('payload parsing', () => {
  it('accepts only a uuid id', () => {
    expect(idArg({ id: ` ${ID} ` }, 'id')).toBe(ID);
    expect(idArg({ id: 'acme' }, 'id')).toBeNull();
    expect(idArg({ id: 7 }, 'id')).toBeNull();
  });

  it('trims text and treats blank as missing', () => {
    expect(textArg({ t: '  Flyers ' }, 't')).toBe('Flyers');
    expect(textArg({ t: '   ' }, 't')).toBeNull();
    expect(textArg({ t: 5 }, 't')).toBeNull();
  });

  it('accepts only a positive whole number of cents', () => {
    expect(centsArg({ c: 125000 }, 'c')).toBe(125000);
    expect(centsArg({ c: 0 }, 'c')).toBeNull();
    expect(centsArg({ c: 12.5 }, 'c')).toBeNull();
    expect(centsArg({ c: '125000' }, 'c')).toBeNull();
  });

  it('accepts only a real YYYY-MM-DD date', () => {
    expect(dateArg({ d: '2026-12-15' }, 'd')).toBe('2026-12-15');
    expect(dateArg({ d: '12/15/2026' }, 'd')).toBeNull();
    expect(dateArg({ d: '2026-13-45' }, 'd')).toBeNull();
  });

  it('formats cents as dollars and today in the local clock', () => {
    expect(dollars(125000)).toBe('$1,250.00');
    expect(dollars(5)).toBe('$0.05');
    expect(dollars('x')).toBe('an unknown amount');
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
