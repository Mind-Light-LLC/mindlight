/**
 * Donation fee math. This runs on the donor's screen, decides what the
 * "cover the fee" toggle adds to a real charge, and is the difference between
 * a nonprofit netting the full gift or eating the processor cut. Every
 * assertion here is about money leaving a real card.
 */
import { describe, expect, it } from 'vitest';
import {
  ACH_CAP,
  ACH_PERCENT,
  PRESET_AMOUNTS,
  STRIPE_FLAT,
  STRIPE_PERCENT,
  calculateFee,
  coverFeeCopy,
} from './constants';

/** What the organization nets when Stripe takes its card fee on the WHOLE charge. */
const cardNet = (total: number) =>
  Math.round((total - Math.round((total * STRIPE_PERCENT + STRIPE_FLAT) * 100) / 100) * 100) / 100;

describe('Stripe fee constants', () => {
  it('matches Stripe standard US card pricing (2.9% + $0.30)', () => {
    expect(STRIPE_PERCENT).toBe(0.029);
    expect(STRIPE_FLAT).toBe(0.3);
  });
});

describe('calculateFee', () => {
  it('grosses up so the fee on the total is covered: (a + 0.30) / (1 - 0.029)', () => {
    expect(calculateFee(25)).toBe(1.06);
    expect(calculateFee(50)).toBe(1.8);
    expect(calculateFee(100)).toBe(3.3);
    expect(calculateFee(250)).toBe(7.78);
    expect(calculateFee(1000)).toBe(30.18);
  });

  it('leaves the organization the full gift after the card fee on the total', () => {
    for (const amount of [...PRESET_AMOUNTS, 1, 7, 12.34, 33.33, 99.99, 5000]) {
      const net = cardNet(amount + calculateFee(amount));
      expect(net, `short at ${amount}`).toBeGreaterThanOrEqual(amount - 0.01);
    }
  });

  it('ACH is 0.8% of the total, capped at $5', () => {
    expect(ACH_PERCENT).toBe(0.008);
    expect(ACH_CAP).toBe(5);
    expect(calculateFee(25, 'ach')).toBe(0.2);
    expect(calculateFee(100, 'ach')).toBe(0.81);
    expect(calculateFee(620, 'ach')).toBe(5);
    expect(calculateFee(10_000, 'ach')).toBe(5);
  });

  it('returns a value rounded to whole cents, never a sub-cent float', () => {
    // A fee of 1.0250000000000001 sent to Stripe as an amount is a hard error;
    // every result must survive a x100 round-trip exactly.
    for (const amount of [1, 7, 12.34, 25, 33.33, 99.99, 250, 1000, 5000]) {
      const fee = calculateFee(amount);
      expect(Number.isInteger(Math.round(fee * 100))).toBe(true);
      expect(fee).toBe(Math.round(fee * 100) / 100);
    }
  });

  it('adds nothing to a zero or invalid amount', () => {
    expect(calculateFee(0)).toBe(0);
    expect(calculateFee(-5)).toBe(0);
    expect(calculateFee(Number.NaN)).toBe(0);
  });

  it('never returns a fee that exceeds the gift itself for any real donation', () => {
    // Below ~$0.31 the flat fee dominates, which is why the UI must not offer
    // sub-dollar gifts. Assert the property holds everywhere it is offered.
    for (const amount of [...PRESET_AMOUNTS, 1, 5, 10, 20]) {
      expect(calculateFee(amount), `fee exceeded gift at ${amount}`).toBeLessThan(amount);
    }
  });

  it('grows monotonically with the gift, so covering more never costs less', () => {
    let previous = -Infinity;
    for (const amount of [1, 10, 25, 50, 100, 250, 500, 1000, 10_000]) {
      const fee = calculateFee(amount);
      expect(fee, `fee fell at ${amount}`).toBeGreaterThan(previous);
      previous = fee;
    }
  });

  it('stays exact at large gifts where float drift would show up', () => {
    expect(calculateFee(10_000)).toBe(298.97);
    expect(calculateFee(25_000)).toBe(746.96);
  });

  it('is stable across repeated calls (pure, no accumulated state)', () => {
    expect(calculateFee(100)).toBe(calculateFee(100));
  });
});

describe('PRESET_AMOUNTS', () => {
  it('offers ascending, positive, whole-dollar presets', () => {
    expect(PRESET_AMOUNTS.length).toBeGreaterThan(0);
    for (const amount of PRESET_AMOUNTS) {
      expect(Number.isInteger(amount)).toBe(true);
      expect(amount).toBeGreaterThan(0);
    }
    expect([...PRESET_AMOUNTS].sort((a, b) => a - b)).toEqual([...PRESET_AMOUNTS]);
  });

  it('has no preset small enough for the flat fee to swallow the gift', () => {
    for (const amount of PRESET_AMOUNTS) {
      expect(amount).toBeGreaterThan(STRIPE_FLAT * 3);
    }
  });
});

describe('coverFeeCopy', () => {
  it('never claims a fee is deducted from the gift', () => {
    for (const on of [true, false]) {
      const copy = coverFeeCopy(on, 1.8, on ? 51.8 : 50);
      expect(`${copy.label} ${copy.detail}`).not.toMatch(/deduct/i);
    }
  });

  it('states the amount added and where the money goes', () => {
    expect(coverFeeCopy(true, 1.8, 51.8)).toEqual({
      label: 'Add $1.80 to cover card processing',
      detail: 'All $51.80 goes to the organization.',
    });
    expect(coverFeeCopy(false, 1.8, 50).detail).toBe('Your full gift goes to the organization.');
  });
});
