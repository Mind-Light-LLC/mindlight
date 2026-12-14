import { describe, expect, it } from 'vitest';
import {
  STALE_REFUSAL,
  collectPatch,
  countField,
  dateField,
  idArg,
  isApproved,
  moneyField,
  readStoredFrom,
  staleRefusalFor,
  textField,
} from './campaignEditPayload';

/**
 * The payload parsing and the client stale check behind the campaign edit
 * handlers. The stale check must mirror the Edge one: refuse when a stored
 * "from" no longer matches, fail closed on a key the live row lacks, and never
 * compare a failed stage-time read.
 */

describe('readStoredFrom', () => {
  it('reads an ok read and keeps only scalar values', () => {
    const stored = readStoredFrom({
      __from: { read: 'ok', values: { goal: 25000, name: 'Spring', bad: { nested: true } } },
    });
    expect(stored).toEqual({ goal: 25000, name: 'Spring' });
  });

  it('returns null for a failed read, a missing value and malformed shapes', () => {
    expect(readStoredFrom({ __from: { read: 'failed' } })).toBeNull();
    expect(readStoredFrom({})).toBeNull();
    expect(readStoredFrom({ __from: 'ok' })).toBeNull();
    expect(readStoredFrom({ __from: [] })).toBeNull();
    expect(readStoredFrom({ __from: { read: 'ok', values: {} } })).toBeNull();
  });
});

describe('staleRefusalFor', () => {
  const staged = { __from: { read: 'ok', values: { goal: 25000, status: 'active' } } };

  it('passes when every stored value still matches', () => {
    expect(staleRefusalFor(staged, { goal: 25000, status: 'active' })).toBeNull();
  });

  it('refuses when a stored value changed', () => {
    expect(staleRefusalFor(staged, { goal: 30000, status: 'active' })).toBe(STALE_REFUSAL);
  });

  it('fails closed when the live row lacks a stored key', () => {
    expect(staleRefusalFor(staged, { goal: 25000 })).toBe(STALE_REFUSAL);
  });

  it('treats a numeric column read back as text as the same number', () => {
    expect(staleRefusalFor(staged, { goal: '25000.00', status: 'active' })).toBeNull();
  });

  it('never equates null, empty text or booleans with a number', () => {
    const zero = { __from: { read: 'ok', values: { goal: 0 } } };
    expect(staleRefusalFor(zero, { goal: null })).toBe(STALE_REFUSAL);
    const empty = { __from: { read: 'ok', values: { name: '' } } };
    expect(staleRefusalFor(empty, { name: 0 })).toBe(STALE_REFUSAL);
    const flag = { __from: { read: 'ok', values: { show: true } } };
    expect(staleRefusalFor(flag, { show: 1 })).toBe(STALE_REFUSAL);
  });

  it('does not compare a failed or absent stage-time read', () => {
    expect(staleRefusalFor({ __from: { read: 'failed' } }, {})).toBeNull();
    expect(staleRefusalFor({}, { goal: 1 })).toBeNull();
  });
});

describe('approval and ids', () => {
  it('is approved only on the literal true flag', () => {
    expect(isApproved({ executeImmediately: true })).toBe(true);
    expect(isApproved({ executeImmediately: 'true' })).toBe(false);
    expect(isApproved({})).toBe(false);
  });

  it('reads a trimmed string id and nothing else', () => {
    expect(idArg({ campaign_id: '  c1 ' }, 'campaign_id')).toBe('c1');
    expect(idArg({ campaign_id: 42 }, 'campaign_id')).toBe('');
  });
});

describe('field parsers', () => {
  it('text: absent, trimmed, empty to null, required and wrong type', () => {
    expect(textField({}, 'name', 'Name')).toEqual({ kind: 'absent' });
    expect(textField({ name: ' Gala ' }, 'name', 'Name')).toEqual({ kind: 'value', value: 'Gala' });
    expect(textField({ name: '' }, 'name', 'Name')).toEqual({ kind: 'value', value: null });
    expect(textField({ name: ' ' }, 'name', 'Name', true).kind).toBe('error');
    expect(textField({ name: 5 }, 'name', 'Name').kind).toBe('error');
  });

  it('money: dollars and commas, cents rounded, negatives refused', () => {
    expect(moneyField({ goal: '$40,000' }, 'goal', 'Goal')).toEqual({
      kind: 'value',
      value: 40000,
    });
    expect(moneyField({ goal: 2.555 }, 'goal', 'Goal')).toEqual({ kind: 'value', value: 2.56 });
    expect(moneyField({ goal: '' }, 'goal', 'Goal')).toEqual({ kind: 'absent' });
    expect(moneyField({ goal: -1 }, 'goal', 'Goal').kind).toBe('error');
    expect(moneyField({ goal: 'lots' }, 'goal', 'Goal').kind).toBe('error');
  });

  it('count: whole numbers of 1 or more only', () => {
    expect(countField({ q: '1,200' }, 'q', 'Quantity')).toEqual({ kind: 'value', value: 1200 });
    expect(countField({}, 'q', 'Quantity')).toEqual({ kind: 'absent' });
    expect(countField({ q: 0 }, 'q', 'Quantity').kind).toBe('error');
    expect(countField({ q: 2.5 }, 'q', 'Quantity').kind).toBe('error');
  });

  it('date: ISO day, clearing to null, and refusing anything else', () => {
    expect(dateField({ d: '2026-06-30' }, 'd', 'Date')).toEqual({
      kind: 'value',
      value: '2026-06-30',
    });
    expect(dateField({ d: '2026-06-30T10:00:00Z' }, 'd', 'Date')).toEqual({
      kind: 'value',
      value: '2026-06-30',
    });
    expect(dateField({ d: null }, 'd', 'Date')).toEqual({ kind: 'value', value: null });
    expect(dateField({}, 'd', 'Date')).toEqual({ kind: 'absent' });
    expect(dateField({ d: 'June 30' }, 'd', 'Date').kind).toBe('error');
    expect(dateField({ d: '2026-13-45' }, 'd', 'Date').kind).toBe('error');
  });

  it('collectPatch keeps values, skips absent fields and stops at the first error', () => {
    expect(
      collectPatch([
        ['name', { kind: 'value', value: 'Gala' }],
        ['goal', { kind: 'absent' }],
      ]),
    ).toEqual({ patch: { name: 'Gala' }, error: null });
    expect(
      collectPatch([
        ['name', { kind: 'value', value: 'Gala' }],
        ['goal', { kind: 'error', message: 'bad goal' }],
      ]),
    ).toEqual({ patch: {}, error: 'bad goal' });
  });
});
