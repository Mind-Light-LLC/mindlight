import { describe, it, expect } from 'vitest';
import { generateQuote, BASE_RATES, ADD_ONS } from './pricingEngine';

describe('pricingEngine', () => {
  it('generates a default quote when no params provided', () => {
    const quote = generateQuote({});

    expect(quote.videoType).toBe('documentary');
    expect(quote.duration).toBe('3-5min');
    expect(quote.lineItems).toBeDefined();

    // Default documentary is 1500, 3-5min is 1.3 multiplier
    // preProductionCost: 1500 * 0.3 * 1.3 = 585
    const preProd = quote.lineItems.find((item) => item.category === 'Pre-Production');
    expect(preProd?.cost).toBe(585);

    // Production: 1 shoot day (800) + 1 interview (150) + 0 extra locations (1) = 950
    const prod = quote.lineItems.find((item) => item.category === 'Production');
    expect(prod?.cost).toBe(950);

    // Post-Production: (600 + 250 + 150) * 1.3 = 1000 * 1.3 = 1300
    const postProd = quote.lineItems.find((item) => item.category === 'Post-Production');
    expect(postProd?.cost).toBe(1300);

    // Deliverables: 0 social cuts = 0 cost
    const deliverables = quote.lineItems.find((item) => item.category === 'Deliverables');
    expect(deliverables?.cost).toBe(0);

    // Total: 585 + 950 + 1300 + 0 = 2835
    expect(quote.total).toBe(2835);
    expect(quote.timeline).toBe('5–7 weeks');
  });

  it('calculates custom parameters correctly', () => {
    const params = {
      videoType: 'brand_film', // base 1200
      duration: '1-2min', // mult 1.0
      shootDays: 2, // 2 * 800 = 1600
      interviewCount: 2, // 2 * 150 = 300
      locationCount: 3, // 2 * 250 = 500  (prod total: 2400)
      socialCuts: 1, // 1 * 150 = 150
      addOns: ['motion_graphics'], // 350
    };

    const quote = generateQuote(params);

    expect(quote.videoType).toBe('brand_film');

    // Pre-prod: 1200 * 0.3 * 1.0 = 360
    // Prod: 2400
    // Post-prod: 1000 * 1.0 = 1000
    // Deliverables: 150
    // Add-ons: 350
    // Total: 360 + 2400 + 1000 + 150 + 350 = 4260
    expect(quote.total).toBe(4260);

    const addOns = quote.lineItems.find((item) => item.category === 'Add-Ons');
    expect(addOns?.cost).toBe(350);
    expect(addOns?.breakdown?.[0].key).toBe('motion_graphics');

    expect(quote.timeline).toBe('3–5 weeks');
  });

  it('handles missing add-on keys gracefully', () => {
    const quote = generateQuote({
      addOns: ['invalid_key', 'teleprompter'],
    });

    const addOns = quote.lineItems.find((item) => item.category === 'Add-Ons');
    // Only teleprompter cost (150) should be added
    expect(addOns?.cost).toBe(150);
  });

  it('ignores negative inputs intuitively', () => {
    const quote = generateQuote({
      shootDays: 0,
      interviewCount: -1,
      locationCount: -5,
      socialCuts: -2,
    });

    const prod = quote.lineItems.find((item) => item.category === 'Production');
    // 0 days (0) + 0 interviews (0) + 0 locations (0) = 0
    expect(prod?.cost).toBe(0);

    const deliverables = quote.lineItems.find((item) => item.category === 'Deliverables');
    expect(deliverables?.cost).toBeUndefined();
  });
});
