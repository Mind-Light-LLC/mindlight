/**
 * useStripePricing: pricing tiers for the public pricing page
 *
 * FALLBACK_TIERS below is the display source of truth (names, prices, notes,
 * and features). The stripe-api pricing action is still fetched, but only to
 * refresh the Stripe product/price ids used by checkout (monthly and annual).
 * Every tier is flat organization-wide pricing with all team members included
 * and zero per-seat or per-task fees (D-2026-11-12a, D-2026-12-03a).
 */
import { useQuery } from '@tanstack/react-query';

/** Annual billing gives 2 months free compared to paying monthly. */
export const ANNUAL_SAVINGS_LABEL = 'Save 17% (2 months free)';

/** Direct 30-minute Calendly scheduling URL for Enterprise pricing inquiries. */
export const ENTERPRISE_CALENDLY_URL = 'https://calendly.com/dishant-mindlight/30min';

/**
 * Fetch products + prices from the consolidated stripe-api Edge Function.
 * Always presents the publishable anon key as Bearer + apikey so public
 * logged-out visitors (or visitors with an expired user session in storage)
 * pass `verify_jwt = true` at the Supabase gateway without 401ing.
 */
export const fetchStripePricing = async () => {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? '';
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';
  const res = await fetch(`${supabaseUrl}/functions/v1/stripe-api`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${anonKey}`,
      apikey: anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'get-pricing' }),
  });

  if (!res.ok) {
    throw new Error('Failed to fetch pricing');
  }

  return res.json();
};

// Display source of truth for the four plans (billing axis only; verification
// is free and is NOT a plan). Every plan includes all team members with zero
// per-seat or per-task fees; tiers separate on shared organization usage
// capacity, autonomy level, and custom widget/kit limits. Plus is $50/mo, Pro
// is $250/mo, and Enterprise says "Reach out for pricing" and opens the
// embedded Calendly scheduler. Pro Max ($250) stopped being sold on 2026-10-05;
// an org already on it keeps its plan (planCatalog.ts). stripe-api only
// refreshes the Stripe product/price ids used by checkout.
const FALLBACK_TIERS = [
  {
    id: 'free',
    stripeProductId: null,
    stripePriceId: null,
    stripePriceIdAnnual: null,
    name: 'Standard',
    price: '0',
    priceAnnual: '0',
    period: '/forever',
    priceNote: 'No credit card required · all team members included',
    description: 'Get discovered, take donations at 0%, and meet Phil with starter capacity.',
    cta: 'Claim Your Profile',
    ctaAction: 'join',
    accent: '#1a1a1a',
    features: [
      { label: 'Default workspace widgets and Phil in Suggest mode', included: true },
      { label: 'Grant discovery, deadlines, and Suggest-mode drafting', included: true },
      { label: 'Donor Management and spreadsheet imports', included: true },
      { label: 'Up to 3 Programs & 3 Campaigns', included: true },
      { label: 'All team members included (no per-seat fees)', included: true },
      { label: 'Phil, your AI assistant, with starter organization capacity', included: true },
    ],
  },
  {
    id: 'plus',
    stripeProductId: null,
    stripePriceId: null,
    stripePriceIdAnnual: null,
    name: 'Mind Light Plus',
    price: '50',
    priceAnnual: '500',
    period: '/mo',
    priceNote: 'Flat organization pricing · all team members included',
    description: 'The full workspace for your whole organization, with standard monthly capacity.',
    cta: 'Start Plus',
    ctaAction: 'checkout',
    accent: '#D4AF37',
    popular: true,
    features: [
      { label: 'Standard organization usage capacity, shared across your team', included: true },
      {
        label: 'Approve mode + build up to 5 custom widgets & install shared kits',
        included: true,
      },
      { label: 'Everything in Standard, with no per-seat or per-task fees', included: true },
      { label: 'Talk to Phil on iMessage and live voice', included: true },
      { label: 'Finances, Donors and Programs, each opening on your role', included: true },
      { label: 'Grant applications, AI Grant Writer, and financial tools', included: true },
    ],
  },
  {
    id: 'pro',
    stripeProductId: null,
    stripePriceId: null,
    stripePriceIdAnnual: null,
    name: 'Mind Light Pro',
    price: '250',
    priceAnnual: '2500',
    period: '/mo',
    priceNote: 'Flat organization pricing · all team members included',
    description: 'Expanded organization usage capacity and Auto mode for active teams.',
    cta: 'Start Pro',
    ctaAction: 'checkout',
    accent: '#1a1a1a',
    features: [
      { label: 'Expanded organization usage capacity for heavy monthly workloads', included: true },
      { label: 'Auto mode + unlimited custom widgets & custom kit authoring', included: true },
      { label: 'Everything in Plus', included: true },
      { label: 'Talk to Phil on iMessage and live voice', included: true },
      { label: '990 prep, audit packets, full grant reports', included: true },
      { label: 'Donor intelligence briefings and giving analysis', included: true },
    ],
  },
  {
    id: 'enterprise',
    stripeProductId: null,
    stripePriceId: null,
    stripePriceIdAnnual: null,
    name: 'Enterprise',
    price: 'Reach out for pricing',
    priceAnnual: 'Reach out for pricing',
    period: '',
    priceNote: 'Sign in with Calendly and choose a time to meet',
    description: 'Custom organization capacity, multi-chapter governance, and dedicated rollout.',
    cta: 'Choose a Time to Meet',
    ctaAction: 'calendly',
    accent: '#1a1a1a',
    features: [
      { label: 'Everything in Pro', included: true },
      { label: 'Custom organization usage capacity and chapter permissions', included: true },
      { label: 'Dedicated onboarding and data migration', included: true },
      { label: 'Custom governance, audit and reporting workflows', included: true },
      { label: 'Direct priority support and scheduled check-ins', included: true },
    ],
  },
];

/**
 * How organization usage capacity works, shown under the plan cards on /pricing
 * and the homepage pricing pane. One entry per line so pages and tests share it.
 */
export const ORG_USAGE_NOTE = {
  title: 'How organization usage works',
  lines: [
    'Every plan includes your whole team with role-based permissions and zero per-seat or per-task fees.',
    'Reading records, opening card-grid tools, importing CSVs, and approving staged work never use capacity.',
    'Your plan sets a shared monthly Phil usage capacity for the entire organization.',
    'When your organization reaches its monthly limit, your records and workspace tools keep working normally.',
    'Organization admins can add rollover usage packs ($20, $50, or $100) anytime or change plans in Settings > Billing.',
  ],
} as const;

type LiveTier = {
  id: string;
  stripeProductId?: string | null;
  stripePriceId?: string | null;
  stripePriceIdAnnual?: string | null;
};

/**
 * Merge live stripe-api pricing data into the tier catalog. FALLBACK_TIERS
 * defines the catalog and all display fields (graduated seat pricing is not
 * expressible by flat amounts). Live Stripe data only refreshes the checkout
 * wiring (product/price ids), and live tiers not in the catalog are dropped.
 */
export const mergeLiveTiers = (data: { tiers?: LiveTier[] } | null | undefined) => {
  const liveTiers = data?.tiers;
  if (!liveTiers || liveTiers.length === 0) {
    return FALLBACK_TIERS;
  }
  return FALLBACK_TIERS.map((fallbackTier) => {
    const liveTier = liveTiers.find((t) => t.id === fallbackTier.id);
    if (!liveTier) return fallbackTier;
    return {
      ...fallbackTier,
      stripeProductId: liveTier.stripeProductId ?? fallbackTier.stripeProductId,
      stripePriceId: liveTier.stripePriceId ?? fallbackTier.stripePriceId,
      stripePriceIdAnnual: liveTier.stripePriceIdAnnual ?? fallbackTier.stripePriceIdAnnual,
    };
  });
};

/**
 * Hook: Fetch live pricing tiers from Stripe
 *
 * Returns { tiers, isLoading, error, isUsingFallback }
 */
export const useStripePricing = () => {
  const query = useQuery({
    queryKey: ['stripe', 'pricing'],
    queryFn: fetchStripePricing,
    staleTime: 30 * 60 * 1000, // 30 min: pricing changes rarely
    gcTime: 60 * 60 * 1000, // 1 hour
    retry: 2,
    placeholderData: { tiers: FALLBACK_TIERS },
    select: mergeLiveTiers,
  });

  return {
    tiers: query.data || FALLBACK_TIERS,
    isLoading: query.isLoading,
    error: query.error,
    isUsingFallback: !query.data || query.isError,
  };
};

// Export fallback for direct use during initial setup
export { FALLBACK_TIERS };
