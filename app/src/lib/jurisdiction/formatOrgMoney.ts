/**
 * Money formatting choke point for an org row.
 *
 * Surfaces pass the org (or a currency code) here instead of hardcoding USD.
 * Disambiguation of the dollar sign lives in `formatJurisdictionMoney`.
 */

import { formatJurisdictionMoney, jurisdictionForOrg, resolveJurisdiction } from './index';

export type OrgMoneyRow =
  | {
      jurisdiction_code?: string | null;
      country?: string | null;
    }
  | null
  | undefined;

export function formatOrgMoney(
  org: OrgMoneyRow,
  amount: number,
  options: { maximumFractionDigits?: number } = {},
): string {
  return formatJurisdictionMoney(jurisdictionForOrg(org), amount, options);
}

/**
 * Format by ISO 4217 code when the caller has currency but not an org row.
 * USD keeps the US locale so existing `$50,000` cells stay byte-identical.
 */
export function formatCurrencyAmount(
  currency: string,
  amount: number,
  options: { maximumFractionDigits?: number; locale?: string } = {},
): string {
  const code = (currency || 'USD').trim().toUpperCase() || 'USD';
  if (code === 'USD') {
    return formatJurisdictionMoney(resolveJurisdiction('US'), amount, {
      maximumFractionDigits: options.maximumFractionDigits,
    });
  }
  const maximumFractionDigits = options.maximumFractionDigits ?? 0;
  try {
    return new Intl.NumberFormat(options.locale ?? 'en', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'code',
      maximumFractionDigits,
    }).format(amount);
  } catch {
    return `${code} ${Math.round(amount).toLocaleString()}`;
  }
}
