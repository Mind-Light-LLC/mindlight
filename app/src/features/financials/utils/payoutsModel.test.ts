import { describe, expect, it } from 'vitest';
import { derivePayoutsHealth, normalizePayouts, summarizeReceived } from './payoutsModel';

describe('derivePayoutsHealth', () => {
  it('returns not_connected when the read reports no account', () => {
    expect(derivePayoutsHealth({ status: { connected: false } })).toEqual({
      kind: 'not_connected',
    });
    expect(derivePayoutsHealth({ status: null })).toEqual({ kind: 'not_connected' });
  });

  it('returns connected with each flag combination normalized to booleans', () => {
    expect(
      derivePayoutsHealth({
        status: {
          connected: true,
          chargesEnabled: true,
          payoutsEnabled: false,
          detailsSubmitted: true,
        },
      }),
    ).toEqual({
      kind: 'connected',
      chargesEnabled: true,
      payoutsEnabled: false,
      detailsSubmitted: true,
    });

    expect(derivePayoutsHealth({ status: { connected: true } })).toEqual({
      kind: 'connected',
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
    });
  });

  it('maps a 403 to forbidden (viewer is not a billing admin)', () => {
    expect(derivePayoutsHealth({ errorStatus: 403, failed: true })).toEqual({ kind: 'forbidden' });
  });

  it('falls back to stale with the last-known charges value on other failures', () => {
    expect(derivePayoutsHealth({ failed: true, chargesEnabledFallback: true })).toEqual({
      kind: 'stale',
      chargesEnabled: true,
    });
    expect(derivePayoutsHealth({ errorStatus: 500, failed: true })).toEqual({
      kind: 'stale',
      chargesEnabled: null,
    });
  });
});

describe('summarizeReceived', () => {
  const NOW = new Date('2026-06-10T12:00:00Z');

  it('counts completed rows only and excludes refunded, pending, and disputed', () => {
    const summary = summarizeReceived(
      [
        { amount: 100, created_at: '2026-06-05T00:00:00Z', status: 'completed' },
        { amount: '50.50', created_at: '2026-05-20T00:00:00Z', status: 'completed' },
        { amount: 75, created_at: '2026-06-01T00:00:00Z', status: 'pending' },
        { amount: 200, created_at: '2026-06-02T00:00:00Z', status: 'refunded' },
        { amount: 10, created_at: '2026-06-03T00:00:00Z', status: 'disputed' },
        { amount: null, created_at: '2026-06-04T00:00:00Z', status: 'completed' },
      ],
      NOW,
    );
    expect(summary.total).toBeCloseTo(150.5);
    expect(summary.count).toBe(3);
    expect(summary.thisMonth).toBeCloseTo(100);
  });

  it('returns zeros for empty input', () => {
    expect(summarizeReceived([], NOW)).toEqual({ thisMonth: 0, total: 0, count: 0 });
  });
});

describe('normalizePayouts', () => {
  it('reads rows from either envelope shape and keeps dollar amounts', () => {
    const rows = [
      {
        id: 'po_1',
        amount: 125.5,
        currency: 'usd',
        status: 'paid',
        arrivalDate: '2026-08-15T00:00:00.000Z',
        created: '2026-08-14T00:00:00.000Z',
        method: 'standard',
        description: null,
      },
    ];
    expect(normalizePayouts({ payouts: rows })).toHaveLength(1);
    expect(normalizePayouts({ data: { payouts: rows } })[0].amount).toBeCloseTo(125.5);
  });

  it('drops idless rows instead of rendering settlements that do not exist', () => {
    const rows = normalizePayouts({ payouts: [{ amount: 10 }, { id: 'po_2', amount: 20 }] });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('po_2');
  });

  it('returns empty for a failed or not-connected payload', () => {
    expect(normalizePayouts(null)).toEqual([]);
    expect(normalizePayouts({ connected: false })).toEqual([]);
  });
});
