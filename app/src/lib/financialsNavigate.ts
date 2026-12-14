/**
 * Finance deep-link helpers for Phil navigate targets.
 *
 * Addresses:
 *   financials
 *   financials:<tab>                 (overview | income | spending | tax | ...)
 *   financials:spending:<pill>       (inbox | vendors | overhead | requests)
 *
 * Legacy pill ids attention|rent still normalize.
 */

export type FinancialsSpendingPill = 'inbox' | 'vendors' | 'overhead' | 'requests';

export type ParsedFinancialsRoute = {
  /** Child tab id inside FinancialsView (overview, spending, tax, ...). */
  tab: string;
  /** Spending SoR pill when tab === 'spending'. */
  spendingPill: FinancialsSpendingPill | null;
};

const SPENDING_PILLS = new Set<string>(['inbox', 'vendors', 'overhead', 'requests']);

export function normalizeSpendingPill(raw: string | null | undefined): FinancialsSpendingPill {
  if (!raw) return 'inbox';
  if (raw === 'attention') return 'inbox';
  if (raw === 'rent') return 'overhead';
  if (SPENDING_PILLS.has(raw)) return raw as FinancialsSpendingPill;
  return 'inbox';
}

/**
 * Parse a dashboard tab id or Phil navigate target into Finance inner state.
 * Unknown suffixes fall back to overview.
 */
export function parseFinancialsRoute(tabId: string | null | undefined): ParsedFinancialsRoute {
  const trimmed = (tabId ?? '').trim().toLowerCase();
  if (!trimmed || trimmed === 'financials') {
    return { tab: 'overview', spendingPill: null };
  }

  const prefix = 'financials:';
  const rest = trimmed.startsWith(prefix) ? trimmed.slice(prefix.length) : trimmed;
  if (!rest) return { tab: 'overview', spendingPill: null };

  const parts = rest.split(':').filter(Boolean);
  const primary = parts[0] || 'overview';

  if (primary === 'spending') {
    const pill = parts[1] ? normalizeSpendingPill(parts[1]) : 'inbox';
    return { tab: 'spending', spendingPill: pill };
  }

  return { tab: primary, spendingPill: null };
}

/** Build a Phil / dashboard navigate target for a Finance workplace. */
export function buildFinancialsNavigateTarget(
  tab: string,
  spendingPill?: FinancialsSpendingPill | null,
): string {
  const clean = tab.trim().toLowerCase();
  if (!clean || clean === 'financials') return 'financials';
  if (clean === 'spending' && spendingPill) {
    return `financials:spending:${normalizeSpendingPill(spendingPill)}`;
  }
  if (clean.startsWith('financials:')) return clean;
  return `financials:${clean}`;
}
