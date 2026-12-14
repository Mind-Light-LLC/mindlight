import { describe, expect, it } from 'vitest';
import { STALE_REFUSAL, editedStaleRefusal, readStoredFrom } from './grantsEditStale';

/**
 * The client half of the stale check: a grants edit refuses when a field it
 * writes moved after Phil read it, and only then.
 */

const ok = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

describe('readStoredFrom', () => {
  it('reads the scalar values Phil stored at stage time', () => {
    expect(readStoredFrom(ok({ status: 'saved', amount: 5, gone: null, flag: true }))).toEqual({
      status: 'saved',
      amount: 5,
      gone: null,
      flag: true,
    });
  });

  it('treats a missing, failed or malformed from as nothing stored', () => {
    expect(readStoredFrom({})).toBeNull();
    expect(readStoredFrom({ __from: { read: 'failed' } })).toBeNull();
    expect(readStoredFrom({ __from: 'ok' })).toBeNull();
    expect(readStoredFrom({ __from: [] })).toBeNull();
    expect(readStoredFrom({ __from: { read: 'ok', values: [] } })).toBeNull();
    expect(readStoredFrom(ok({}))).toBeNull();
  });

  it('drops values that are not scalars', () => {
    expect(readStoredFrom(ok({ nested: { a: 1 }, nan: Number.NaN, kept: 'x' }))).toEqual({
      kept: 'x',
    });
  });
});

describe('editedStaleRefusal', () => {
  it('passes when every edited field still holds what the approver saw', () => {
    const args = ok({ status: 'in_progress', notes: 'old' });
    expect(editedStaleRefusal(args, ['status'], { status: 'in_progress', notes: 'new' })).toBe(
      null,
    );
  });

  it('refuses when an edited field moved', () => {
    expect(editedStaleRefusal(ok({ status: 'saved' }), ['status'], { status: 'submitted' })).toBe(
      STALE_REFUSAL,
    );
  });

  it('refuses when the live row lacks an edited field it cannot compare', () => {
    expect(editedStaleRefusal(ok({ status: 'saved' }), ['status'], {})).toBe(STALE_REFUSAL);
  });

  it('compares a numeric column whether it arrives as a number or a string', () => {
    expect(editedStaleRefusal(ok({ amount: 40000 }), ['amount'], { amount: '40000' })).toBe(null);
    expect(editedStaleRefusal(ok({ amount: '40000' }), ['amount'], { amount: 40000 })).toBe(null);
    expect(editedStaleRefusal(ok({ amount: 40000 }), ['amount'], { amount: '45000' })).toBe(
      STALE_REFUSAL,
    );
  });

  it('never refuses without a stored from, or for a key it did not store', () => {
    expect(editedStaleRefusal({}, ['status'], { status: 'x' })).toBe(null);
    expect(editedStaleRefusal(ok({ notes: 'a' }), ['status'], { status: 'x' })).toBe(null);
  });
});
