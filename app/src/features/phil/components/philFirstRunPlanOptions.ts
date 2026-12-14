import { FALLBACK_TIERS } from '@hooks/useStripePricing';

export type PhilPlanTierChoice = 'free' | 'plus' | 'pro';

export interface PhilFirstRunPlanOption {
  id: PhilPlanTierChoice;
  label: string;
  detail: string;
}

const PLAN_ORDER: readonly PhilPlanTierChoice[] = ['free', 'plus', 'pro'];

function formatCatalogPrice(price: string, period: string | undefined): string | null {
  if (!/^\d+(\.\d+)?$/.test(price)) return null;
  if (price === '0') return '$0';
  return `$${price}${period === '/mo' ? '/mo' : ''}`;
}

/**
 * Plan chips for first-run setup. Names, prices, and descriptions come from
 * the pricing catalog. A tier missing from that catalog is omitted rather
 * than given a price written into this file.
 */
export function philFirstRunPlanOptions(): PhilFirstRunPlanOption[] {
  return PLAN_ORDER.flatMap((id) => {
    const tier = FALLBACK_TIERS.find((row) => row.id === id);
    if (!tier) return [];
    const price = formatCatalogPrice(String(tier.price), tier.period);
    const shortName = tier.name.replace(/^Mind Light /, '');
    return [
      {
        id,
        label: price ? `${shortName} (${price})` : shortName,
        detail: tier.description,
      },
    ];
  });
}
