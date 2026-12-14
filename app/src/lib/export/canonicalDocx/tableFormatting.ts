import type {
  CanonicalDocxCellValue,
  CanonicalDocxRowKind,
  CanonicalDocxRuleBelow,
  CanonicalDocxTableColumn,
} from './types';

export const ACCOUNTING_NOT_RECORDED = 'Not recorded';

export function ptToTwips(pt: number): number {
  return Math.max(0, Math.round(pt * 20));
}

export function ptToHalfPt(pt: number): number {
  return Math.max(2, Math.round(pt * 2));
}

export function hexToOoXmlColor(hex: string | null | undefined, fallbackHex = '#14110b'): string {
  const clean = (value: string) => value.trim().replace(/^#/, '');
  const candidate = typeof hex === 'string' ? clean(hex) : '';
  if (/^[0-9a-fA-F]{6}$/.test(candidate)) return candidate.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(candidate)) {
    return candidate
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
  }
  const fb = clean(fallbackHex);
  return /^[0-9a-fA-F]{6}$/.test(fb) ? fb.toUpperCase() : '14110B';
}

function defaultColumnWeights(columns: readonly CanonicalDocxTableColumn[]): number[] {
  const weights: number[] = columns.map((col, idx): number => {
    if (idx === 0 && col.format === 'text') return 2.4;
    if (col.format === 'currency_cents') return 1.1;
    if (col.format === 'integer') return 0.95;
    if (col.format === 'percent') return 0.85;
    return 1.25;
  });
  if (weights.length > 1 && weights.every((w) => Math.abs(w - weights[0]) < 1e-6)) {
    weights[0] = weights[0] * 1.45;
  }
  return weights;
}

export function computeColumnWidthsTwips(
  ratios: readonly number[],
  columns: readonly CanonicalDocxTableColumn[],
  contentWidthTwips: number,
): number[] {
  if (columns.length === 0) return [];
  if (columns.length === 1) return [contentWidthTwips];

  const validRatios =
    ratios.length === columns.length && ratios.every((r) => Number.isFinite(r) && r > 0)
      ? [...ratios]
      : defaultColumnWeights(columns);

  const sum = validRatios.reduce((acc, r) => acc + r, 0);
  const widths: number[] = [];
  let allocated = 0;

  for (let i = 0; i < validRatios.length - 1; i++) {
    const colWidth = Math.max(360, Math.round((validRatios[i] / sum) * contentWidthTwips));
    widths.push(colWidth);
    allocated += colWidth;
  }
  widths.push(Math.max(360, contentWidthTwips - allocated));
  return widths;
}

export function formatCpaCurrencyCents(
  cents: number | null | undefined,
  options: {
    cpaFirstAndTotalCurrencySymbol: boolean;
    isFirstNumericDataRow: boolean;
    rowKind: CanonicalDocxRowKind;
    ruleBelow: CanonicalDocxRuleBelow;
  },
): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return ACCOUNTING_NOT_RECORDED;
  }
  const roundedCents = Math.round(cents);
  const absCents = Math.abs(roundedCents);
  const showDecimals = absCents % 100 !== 0;
  const isDoubleRuledTotal = options.ruleBelow === 'double';
  const showSymbol = options.cpaFirstAndTotalCurrencySymbol
    ? options.isFirstNumericDataRow || isDoubleRuledTotal
    : true;
  const digits = (absCents / 100).toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${roundedCents < 0 ? '-' : ''}${showSymbol ? '$' : ''}${digits}`;
}

export interface FormattedDocxCell {
  text: string;
  isMissing: boolean;
}

export function formatAccountingDocxCell(
  raw: CanonicalDocxCellValue,
  col: CanonicalDocxTableColumn,
  ctx: {
    isFirstNumericDataRow: boolean;
    rowKind: CanonicalDocxRowKind;
    ruleBelow: CanonicalDocxRuleBelow;
  },
): FormattedDocxCell {
  if (col.format === 'text') {
    return { text: raw === null || raw === undefined ? '' : String(raw), isMissing: false };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0
      ? { text: trimmed, isMissing: false }
      : { text: ACCOUNTING_NOT_RECORDED, isMissing: true };
  }
  if (raw === null || raw === undefined || !Number.isFinite(raw)) {
    return { text: ACCOUNTING_NOT_RECORDED, isMissing: true };
  }
  if (col.format === 'currency_cents') {
    return {
      text: formatCpaCurrencyCents(raw, {
        cpaFirstAndTotalCurrencySymbol: col.cpaFirstAndTotalCurrencySymbol,
        isFirstNumericDataRow: ctx.isFirstNumericDataRow,
        rowKind: ctx.rowKind,
        ruleBelow: ctx.ruleBelow,
      }),
      isMissing: false,
    };
  }
  if (col.format === 'percent') {
    return {
      text: `${raw.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`,
      isMissing: false,
    };
  }
  return { text: Math.round(raw).toLocaleString('en-US'), isMissing: false };
}
