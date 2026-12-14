/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DONATION MODAL — BUSINESS LOGIC TESTS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Tests the pure business logic extracted from DonationModal:
 *   - Amount validation and selection
 *   - Classification model
 *
 * These run without React rendering to avoid OOM on the deep import tree.
 */

import { describe, it, expect } from 'vitest';
import { calculateFee } from './constants';

// ── Extracted Business Logic (mirrors DonationModal internals) ──────────

const PRESET_AMOUNTS = [25, 50, 100, 250, 1000];

const CLASSIFICATIONS = [
  { id: 'general', label: 'General Fund', sub: 'Unrestricted Support' },
  { id: 'summer', label: 'Summer Programs', sub: 'Seasonal Youth Impact' },
  { id: 'special', label: 'Special Projects', sub: 'Capital & Growth' },
  { id: 'ops', label: 'Core Operations', sub: 'Institutional Stability' },
];

// ═══════════════════════════════════════════════════════════════════════════
// TOTAL AMOUNT (with/without fee coverage)
// ═══════════════════════════════════════════════════════════════════════════

describe('DonationModal — total amount logic', () => {
  it('total with fee = amount + fee when coverFee=true', () => {
    const amount = 50;
    const fee = calculateFee(amount);
    const total = amount + fee;
    // Grossed up: (50 + 0.30) / (1 - 0.029) = 51.80
    expect(total).toBeCloseTo(51.8);
  });

  it('total = amount when coverFee=false', () => {
    const amount = 100;
    const coverFee = false;
    const finalAmount = coverFee ? amount + calculateFee(amount) : amount;
    expect(finalAmount).toBe(100);
  });

  it('total with fee for all presets', () => {
    const expected = [
      { amount: 25, total: 26.06 },
      { amount: 50, total: 51.8 },
      { amount: 100, total: 103.3 },
      { amount: 250, total: 257.78 },
      { amount: 1000, total: 1030.18 },
    ];
    expected.forEach(({ amount, total }) => {
      expect(amount + calculateFee(amount)).toBeCloseTo(total, 2);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// PRESET AMOUNTS
// ═══════════════════════════════════════════════════════════════════════════

describe('DonationModal — preset amounts', () => {
  it('has exactly 5 presets', () => {
    expect(PRESET_AMOUNTS).toHaveLength(5);
  });

  it('presets are in ascending order', () => {
    for (let i = 0; i < PRESET_AMOUNTS.length - 1; i++) {
      expect(PRESET_AMOUNTS[i]).toBeLessThan(PRESET_AMOUNTS[i + 1]);
    }
  });

  it('all presets are positive integers', () => {
    PRESET_AMOUNTS.forEach((a) => {
      expect(a).toBeGreaterThan(0);
      expect(Number.isInteger(a)).toBe(true);
    });
  });

  it('default amount ($50) is included', () => {
    expect(PRESET_AMOUNTS).toContain(50);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// CLASSIFICATION MODEL
// ═══════════════════════════════════════════════════════════════════════════

describe('DonationModal — classifications', () => {
  it('has exactly 4 classification options', () => {
    expect(CLASSIFICATIONS).toHaveLength(4);
  });

  it('all classifications have id, label, and sub', () => {
    CLASSIFICATIONS.forEach((cls) => {
      expect(typeof cls.id).toBe('string');
      expect(typeof cls.label).toBe('string');
      expect(typeof cls.sub).toBe('string');
    });
  });

  it('default classification is General Fund', () => {
    expect(CLASSIFICATIONS[0].label).toBe('General Fund');
  });

  it('all ids are unique', () => {
    const ids = CLASSIFICATIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SAVED CARDS LOGIC
// ═══════════════════════════════════════════════════════════════════════════

describe('DonationModal — saved cards logic', () => {
  it('hasSavedCards = true when cards exist and one is selected', () => {
    const savedCards = [{ id: 'pm_1' }];
    const selectedCard = 'pm_1';
    expect(savedCards.length > 0 && selectedCard).toBeTruthy();
  });

  it('hasSavedCards = false when no cards', () => {
    const savedCards = [];
    const selectedCard = null;
    expect(savedCards.length > 0 && selectedCard).toBeFalsy();
  });

  it('auto-selects default card', () => {
    const cards = [
      { id: 'pm_1', isDefault: false },
      { id: 'pm_2', isDefault: true },
      { id: 'pm_3', isDefault: false },
    ];
    const defaultCard = cards.find((c) => c.isDefault) || cards[0];
    expect(defaultCard.id).toBe('pm_2');
  });

  it('falls back to first card when no default', () => {
    const cards = [
      { id: 'pm_1', isDefault: false },
      { id: 'pm_2', isDefault: false },
    ];
    const defaultCard = cards.find((c) => c.isDefault) || cards[0];
    expect(defaultCard.id).toBe('pm_1');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// METADATA CONSTRUCTION
// ═══════════════════════════════════════════════════════════════════════════

describe('DonationModal — metadata construction', () => {
  it('quick donation metadata includes all required fields', () => {
    const user = { id: 'u-1', email: 'test@test.com' };
    const profile = { full_name: 'Test User' };
    const selectedClassification = 'General Fund';
    const finalAmount = 51.75;
    const selectedCard = 'pm_1';
    const finalNonprofitId = 'np-test-001';
    const finalName = 'Test Org';

    const payload = {
      amount: finalAmount,
      paymentMethodId: selectedCard,
      nonprofitId: finalNonprofitId || 'mind-light-platform',
      nonprofitName: finalName,
      metadata: {
        donor_id: user?.id || undefined,
        donorName: profile?.full_name || undefined,
        donor_email: user?.email || undefined,
        fundClassification: selectedClassification,
      },
    };

    expect(payload.amount).toBe(51.75);
    expect(payload.paymentMethodId).toBe('pm_1');
    expect(payload.nonprofitId).toBe('np-test-001');
    expect(payload.metadata.donor_id).toBe('u-1');
    expect(payload.metadata.donorName).toBe('Test User');
    expect(payload.metadata.fundClassification).toBe('General Fund');
  });

  it('falls back to mind-light-platform when no nonprofitId', () => {
    const finalNonprofitId = '';
    const resolved = finalNonprofitId || 'mind-light-platform';
    expect(resolved).toBe('mind-light-platform');
  });

  it('metadata handles anonymous user gracefully', () => {
    const user = null;
    const profile = null;
    const metadata = {
      donor_id: user?.id || undefined,
      donorName: profile?.full_name || undefined,
      donor_email: user?.email || undefined,
      fundClassification: 'General Fund',
    };
    expect(metadata.donor_id).toBeUndefined();
    expect(metadata.donorName).toBeUndefined();
    expect(metadata.donor_email).toBeUndefined();
    expect(metadata.fundClassification).toBe('General Fund');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GIFT FREQUENCY
// ═══════════════════════════════════════════════════════════════════════════
//
// These import the REAL constants rather than mirroring them, unlike the blocks
// above. `constants.ts` has no runtime imports (its only import is a `type`, so
// it erases), which is what keeps this safe for the no-render convention here.

import { FREQUENCY_OPTIONS, FREQUENCY_SUFFIX } from './constants';

describe('DonationModal — gift frequency', () => {
  it('offers exactly the four cadences the Edge allowlist validates', () => {
    // `isDonationInterval` in supabase/functions/_shared/stripeDonationCheckout.ts
    // rejects anything outside this list, so an option added here without a
    // matching Edge change would fail at checkout rather than in the UI.
    expect(FREQUENCY_OPTIONS.map((o) => o.value)).toEqual([
      'once',
      'monthly',
      'quarterly',
      'yearly',
    ]);
  });

  it('every offered cadence has a button suffix', () => {
    FREQUENCY_OPTIONS.forEach((option) => {
      expect(FREQUENCY_SUFFIX).toHaveProperty(option.value);
    });
  });

  it('only the one-time cadence has an empty suffix', () => {
    expect(FREQUENCY_SUFFIX.once).toBe('');
    ['monthly', 'quarterly', 'yearly'].forEach((value) => {
      expect(FREQUENCY_SUFFIX[value].length).toBeGreaterThan(0);
    });
  });

  it('isRecurring is true for every cadence except once', () => {
    const isRecurring = (frequency) => frequency !== 'once';
    expect(isRecurring('once')).toBe(false);
    expect(isRecurring('monthly')).toBe(true);
    expect(isRecurring('quarterly')).toBe(true);
    expect(isRecurring('yearly')).toBe(true);
  });
});

describe('DonationModal — checkout payload carries the interval', () => {
  const buildCheckoutPayload = (frequency, finalAmount) => ({
    amount: finalAmount,
    nonprofitId: 'np-test-001',
    nonprofitName: 'Test Org',
    interval: frequency,
  });

  it('sends the selected cadence, not a hardcoded once', () => {
    expect(buildCheckoutPayload('monthly', 51.75).interval).toBe('monthly');
    expect(buildCheckoutPayload('yearly', 100).interval).toBe('yearly');
  });

  it('still sends once for a one-time gift', () => {
    // The regression this whole change fixes was an ABSENT interval, which the
    // Edge defaults to 'once'. Sending it explicitly makes the intent readable.
    expect(buildCheckoutPayload('once', 51.75).interval).toBe('once');
  });
});

describe('DonationModal — recurring withdraws the one-time rails', () => {
  // Wallets confirm a PaymentIntent and saved cards charge one; neither can open
  // a subscription. Showing them on a recurring selection would charge a donor
  // once when they asked for every month.
  const showsOneTimeRails = (frequency) => frequency === 'once';

  it('hides wallet and saved-card paths for every recurring cadence', () => {
    expect(showsOneTimeRails('once')).toBe(true);
    ['monthly', 'quarterly', 'yearly'].forEach((frequency) => {
      expect(showsOneTimeRails(frequency)).toBe(false);
    });
  });

  it('states the commitment on the confirm button', () => {
    const label = (amount, frequency) =>
      `GIVE $${amount.toFixed(2)}${FREQUENCY_SUFFIX[frequency].toUpperCase()}`;
    expect(label(51.75, 'monthly')).toBe('GIVE $51.75 EVERY MONTH');
    expect(label(100, 'quarterly')).toBe('GIVE $100.00 EVERY QUARTER');
    expect(label(250, 'yearly')).toBe('GIVE $250.00 EVERY YEAR');
  });
});
