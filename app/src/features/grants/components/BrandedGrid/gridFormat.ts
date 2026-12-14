/**
 * BrandedGrid formatting helpers.
 *
 * Numeric column kinds store a raw string and render a formatted display on
 * blur. Currency goes through formatCurrencyAmount so a Canadian workspace
 * does not silently print USD. Default remains USD for callers that have not
 * passed a code yet.
 */

import type { ColumnType } from './brandedGridTypes';
import { formatCurrencyAmount } from '@/lib/jurisdiction/formatOrgMoney';

/** Parse a raw cell string into a number, ignoring currency/percent symbols and grouping. */
export function parseNumeric(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** True when a column kind participates in numeric totals/formatting. */
export function isNumericType(type: ColumnType): boolean {
  return type === 'number' || type === 'currency' || type === 'percent';
}

export function formatDisplay(raw: string, type: ColumnType, currency = 'USD'): string {
  if (type === 'text') return raw;
  if (!raw.trim()) return '';
  const n = parseNumeric(raw);
  if (type === 'currency') {
    return formatCurrencyAmount(currency, n, {
      maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
    });
  }
  if (type === 'percent') {
    return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  }
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** Format a computed total (already a number) for the footer row. */
export function formatTotal(value: number, type: ColumnType, currency = 'USD'): string {
  if (type === 'currency') {
    return formatCurrencyAmount(currency, value, {
      maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    });
  }
  if (type === 'percent') {
    return `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  }
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
