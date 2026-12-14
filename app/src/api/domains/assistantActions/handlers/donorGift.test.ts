import { describe, expect, it } from 'vitest';
import { DONOR_GIFT_METHODS, giftIncomePayload, parseDonorGift } from './donorGift';

describe('parseDonorGift', () => {
  it('keeps the gift in cents and converts once to the dollar column', () => {
    const out = parseDonorGift({
      name: ' Ana Ruiz ',
      email: 'ana@example.org',
      amount_cents: 25050,
      gift_date: '2026-11-20',
      method: 'Check',
      notes: 'Year-end gift',
    });
    expect(out).toEqual({
      ok: true,
      gift: {
        donorName: 'Ana Ruiz',
        donorEmail: 'ana@example.org',
        amountCents: 25050,
        amountDollars: 250.5,
        giftDate: '2026-11-20',
        method: 'check',
        note: 'Year-end gift',
      },
    });
  });

  it('refuses an unknown amount instead of saving 0', () => {
    for (const amount of [undefined, null, '']) {
      const out = parseDonorGift({ name: 'Ana', amount_cents: amount });
      expect(out.ok).toBe(false);
      if (!out.ok) expect(out.reasonCode).toBe('missing_gift_amount');
    }
  });

  it('refuses zero, negative, fractional and string amounts', () => {
    for (const amount of [0, -100, 12.5, '2500']) {
      const out = parseDonorGift({ name: 'Ana', amount_cents: amount });
      expect(out.ok).toBe(false);
      if (!out.ok) expect(out.reasonCode).toBe('invalid_gift_amount');
    }
  });

  it('checks identity, email, date and method', () => {
    const codes = [
      parseDonorGift({ amount_cents: 100 }),
      parseDonorGift({ name: 'Ana', email: 'nope', amount_cents: 100 }),
      parseDonorGift({ name: 'Ana', amount_cents: 100, gift_date: '11/20/2026' }),
      parseDonorGift({ name: 'Ana', amount_cents: 100, method: 'crypto' }),
    ].map((r) => (r.ok ? 'ok' : r.reasonCode));
    expect(codes).toEqual([
      'missing_donor_identity',
      'invalid_email',
      'invalid_gift_date',
      'invalid_gift_method',
    ]);
  });

  it('leaves an absent date and method empty rather than inventing them', () => {
    const out = parseDonorGift({ email: 'a@b.org', amount_cents: 100 });
    expect(out.ok && out.gift).toMatchObject({
      donorName: 'a@b.org',
      giftDate: null,
      method: null,
    });
    expect(DONOR_GIFT_METHODS).toContain('check');
  });

  it('builds the hand-entry pipeline payload with the dollar amount and the key', () => {
    const parsed = parseDonorGift({
      name: 'Ana Ruiz',
      email: 'Ana@Example.org',
      amount_cents: 12345,
      gift_date: '2026-11-20',
      method: 'card',
    });
    if (!parsed.ok) throw new Error(parsed.message);
    const out = giftIncomePayload(parsed.gift, 'phil-donor-add-k1');
    expect(out.donor).toMatchObject({
      first_name: 'Ana',
      last_name: 'Ruiz',
      email: 'ana@example.org',
    });
    expect(out.transaction).toMatchObject({
      external_id: 'phil-donor-add-k1',
      amount: 123.45,
      received_date: '2026-11-20',
      created_at: '2026-11-20T12:00:00.000Z',
      payment_method: 'card',
      status: 'completed',
      is_noncash: false,
    });
  });
});
