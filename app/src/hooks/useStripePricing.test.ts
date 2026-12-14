import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ENTERPRISE_CALENDLY_URL,
  FALLBACK_TIERS,
  ORG_USAGE_NOTE,
  fetchStripePricing,
  mergeLiveTiers,
} from './useStripePricing';

describe('pricing tier catalog (FALLBACK_TIERS)', () => {
  it('offers four plans: Standard (free), Plus, Pro, and Enterprise; Pro Max is no longer sold', () => {
    expect(FALLBACK_TIERS.map((t) => t.id)).toEqual(['free', 'plus', 'pro', 'enterprise']);
    expect(FALLBACK_TIERS.map((t) => t.name)).toEqual([
      'Standard',
      'Mind Light Plus',
      'Mind Light Pro',
      'Enterprise',
    ]);
  });

  it('includes an Enterprise tier that says reach out for pricing and links to the Calendly scheduler', () => {
    const enterprise = FALLBACK_TIERS.find((t) => t.id === 'enterprise');
    expect(enterprise?.price).toBe('Reach out for pricing');
    expect(enterprise?.priceAnnual).toBe('Reach out for pricing');
    expect(enterprise?.ctaAction).toBe('calendly');
    expect(enterprise?.cta).toBe('Choose a Time to Meet');
    expect(ENTERPRISE_CALENDLY_URL).toBe('https://calendly.com/dishant-mindlight/30min');
  });

  it('prices Plus at $50/mo as flat organization pricing with all team members included and no per-seat or per-task fees', () => {
    const plus = FALLBACK_TIERS.find((t) => t.id === 'plus');
    expect(plus?.price).toBe('50');
    expect(plus?.priceAnnual).toBe('500');
    expect(plus?.period).toBe('/mo');
    expect(plus?.priceNote).toBe('Flat organization pricing · all team members included');
    expect(plus?.ctaAction).toBe('checkout');
  });

  it('marks Plus, and only Plus, as the popular plan', () => {
    expect(FALLBACK_TIERS.filter((t) => t.popular).map((t) => t.id)).toEqual(['plus']);
  });

  it('prices Pro at $250/mo as flat organization pricing with all team members included', () => {
    const pro = FALLBACK_TIERS.find((t) => t.id === 'pro');
    expect(pro?.price).toBe('250');
    expect(pro?.priceAnnual).toBe('2500');
    expect(pro?.period).toBe('/mo');
    expect(pro?.priceNote).toBe('Flat organization pricing · all team members included');
  });

  it('includes grant discovery, Suggest-mode drafting, and all team members in Standard without promising AI Grant Writer', () => {
    const free = FALLBACK_TIERS.find((t) => t.id === 'free');
    expect(free?.features).toContainEqual({
      label: 'Grant discovery, deadlines, and Suggest-mode drafting',
      included: true,
    });
    expect(free?.features).toContainEqual({
      label: 'All team members included (no per-seat fees)',
      included: true,
    });
    expect(free?.features.map((f) => f.label)).not.toContain('AI Grant Writer');
  });

  it('sells flat organization capacity: no per-seat charges, per-task counts, request caps, or raw token counts in feature copy', () => {
    const allCopy = JSON.stringify({ FALLBACK_TIERS, ORG_USAGE_NOTE });
    expect(allCopy).not.toMatch(/requests?\s*\/\s*day/i);
    expect(allCopy).not.toMatch(/tokens/i);
    expect(allCopy).not.toContain('$1.25');
    expect(allCopy).not.toMatch(/\$5\/mo per member/i);
    expect(allCopy).not.toMatch(/\b(3|5|10) team (seats|members)\b/i);
    expect(allCopy).not.toMatch(/15 tasks/i);
  });

  it('leads Plus with standard organization usage capacity and Pro with expanded organization usage capacity', () => {
    const labelsOf = (id: string) =>
      FALLBACK_TIERS.find((t) => t.id === id)!.features.map((f) => f.label);
    const plus = labelsOf('plus');
    const pro = labelsOf('pro');
    expect(plus[0]).toBe('Standard organization usage capacity, shared across your team');
    expect(plus).toEqual(
      expect.arrayContaining([
        'Approve mode + build up to 5 custom widgets & install shared kits',
        'Talk to Phil on iMessage and live voice',
        'Finances, Donors and Programs, each opening on your role',
        'Grant applications, AI Grant Writer, and financial tools',
      ]),
    );
    expect(pro[0]).toBe('Expanded organization usage capacity for heavy monthly workloads');
    expect(pro).toContain('Auto mode + unlimited custom widgets & custom kit authoring');
    expect(pro).toContain('Talk to Phil on iMessage and live voice');
    expect(pro.join(' | ')).toMatch(/990 prep, audit packets, full grant reports/);
    expect(pro.join(' | ')).toMatch(/donor intelligence/i);
  });

  it('explains organization usage capacity, safe limit behavior, and top-up packs ($20, $50, $100)', () => {
    const text = ORG_USAGE_NOTE.lines.join(' ');
    expect(ORG_USAGE_NOTE.title).toBe('How organization usage works');
    expect(text).toMatch(/zero per-seat or per-task fees/);
    expect(text).toMatch(/records and workspace tools keep working normally/);
    expect(text).toContain('$20, $50, or $100');
  });

  it('keeps em dashes out of every line of pricing copy', () => {
    const allText = JSON.stringify({ FALLBACK_TIERS, ORG_USAGE_NOTE });
    expect(allText).not.toContain('\u2014');
  });

  it('promises unlimited Phil on no plan', () => {
    const labelsFor = (id: string) =>
      FALLBACK_TIERS.find((t) => t.id === id)!
        .features.map((f) => f.label)
        .join(' | ');
    expect(labelsFor('free')).not.toMatch(/unlimited phil/i);
    expect(labelsFor('plus')).not.toMatch(/unlimited phil/i);
    expect(labelsFor('pro')).not.toMatch(/unlimited phil/i);
  });

  it('opens the full workspace at Plus: financials advertised from $50, not on free', () => {
    const labelsFor = (id: string) =>
      FALLBACK_TIERS.find((t) => t.id === id)!
        .features.map((f) => f.label)
        .join(' | ');
    expect(labelsFor('free')).not.toMatch(/financial/i);
    expect(labelsFor('plus')).toMatch(/financial/i);
  });

  it('never says CRM and never sells trust: no verified plan, no purchasable badge', () => {
    const allText = JSON.stringify(FALLBACK_TIERS).toLowerCase();
    expect(allText).not.toContain('trust badge');
    expect(allText).not.toMatch(/\bcrm\b/);
    expect(FALLBACK_TIERS.some((t) => t.id === 'verified')).toBe(false);
  });
});

describe('mergeLiveTiers', () => {
  it('returns the catalog when live data is missing or empty', () => {
    expect(mergeLiveTiers(undefined)).toEqual(FALLBACK_TIERS);
    expect(mergeLiveTiers(null)).toEqual(FALLBACK_TIERS);
    expect(mergeLiveTiers({ tiers: [] })).toEqual(FALLBACK_TIERS);
  });

  it('takes checkout ids from live data but never display fields', () => {
    const merged = mergeLiveTiers({
      tiers: [
        {
          id: 'plus',
          stripeProductId: 'prod_live',
          stripePriceId: 'price_live',
          stripePriceIdAnnual: 'price_live_annual',
          // Stale flat Stripe price must not override seat-based display
          name: 'Plus (old)',
          price: '49',
        } as never,
      ],
    });
    const plus = merged.find((t) => t.id === 'plus');
    expect(plus?.stripeProductId).toBe('prod_live');
    expect(plus?.stripePriceId).toBe('price_live');
    expect(plus?.stripePriceIdAnnual).toBe('price_live_annual');
    expect(plus?.name).toBe('Mind Light Plus');
    expect(plus?.price).toBe('50');
  });

  it('drops live tiers that are not in the catalog (retired verified plan)', () => {
    const merged = mergeLiveTiers({
      tiers: [
        { id: 'verified', stripeProductId: 'prod_v', stripePriceId: 'price_v' },
        { id: 'pro', stripeProductId: 'prod_p', stripePriceId: 'price_p' },
      ],
    });
    expect(merged.map((t) => t.id)).toEqual(['free', 'plus', 'pro', 'enterprise']);
  });
});

describe('fetchStripePricing', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('posts action get-pricing to stripe-api with the anon key Bearer header for logged-out visitors', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-jwt-token');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          tiers: [{ id: 'plus', stripeProductId: 'prod_1', stripePriceId: 'price_1' }],
        }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStripePricing();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('https://example.supabase.co/functions/v1/stripe-api', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer anon-jwt-token',
        apikey: 'anon-jwt-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'get-pricing' }),
    });
    expect(result).toEqual({
      tiers: [{ id: 'plus', stripeProductId: 'prod_1', stripePriceId: 'price_1' }],
    });
  });

  it('throws when stripe-api returns a non-ok status', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-jwt-token');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }),
    );

    await expect(fetchStripePricing()).rejects.toThrow('Failed to fetch pricing');
  });
});
