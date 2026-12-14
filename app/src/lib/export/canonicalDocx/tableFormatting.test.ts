// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ACCOUNTING_NOT_RECORDED,
  computeColumnWidthsTwips,
  formatAccountingDocxCell,
  formatCpaCurrencyCents,
  hexToOoXmlColor,
  ptToHalfPt,
  ptToTwips,
} from './tableFormatting';
import type { CanonicalDocxTableColumn } from './types';

const TEXT_COL: CanonicalDocxTableColumn = {
  key: 'label',
  label: 'Category',
  align: 'left',
  format: 'text',
  cpaFirstAndTotalCurrencySymbol: false,
};

const CURRENCY_COL: CanonicalDocxTableColumn = {
  key: 'amount',
  label: 'Amount',
  align: 'right',
  format: 'currency_cents',
  cpaFirstAndTotalCurrencySymbol: true,
};

const INTEGER_COL: CanonicalDocxTableColumn = {
  key: 'count',
  label: 'Count',
  align: 'right',
  format: 'integer',
  cpaFirstAndTotalCurrencySymbol: false,
};

const PERCENT_COL: CanonicalDocxTableColumn = {
  key: 'pct',
  label: 'Share',
  align: 'right',
  format: 'percent',
  cpaFirstAndTotalCurrencySymbol: false,
};

describe('tableFormatting', () => {
  it('converts points to OOXML twips and half-points with safe lower bounds', () => {
    expect(ptToTwips(72)).toBe(1440);
    expect(ptToTwips(1.26)).toBe(25);
    expect(ptToTwips(-10)).toBe(0);

    expect(ptToHalfPt(11)).toBe(22);
    expect(ptToHalfPt(9.5)).toBe(19);
    expect(ptToHalfPt(0)).toBe(2);
    expect(ptToHalfPt(-4)).toBe(2);
  });

  it('normalizes 6-digit and 3-digit hex colors and falls back cleanly', () => {
    expect(hexToOoXmlColor('#1e3a5f')).toBe('1E3A5F');
    expect(hexToOoXmlColor('  d9d6cd ')).toBe('D9D6CD');
    expect(hexToOoXmlColor('#1af')).toBe('11AAFF');
    expect(hexToOoXmlColor(null, '#5c5b55')).toBe('5C5B55');
    expect(hexToOoXmlColor('not-a-hex', 'bad-fallback')).toBe('14110B');
  });

  it('computes column widths from explicit ratios or format-weighted defaults', () => {
    expect(computeColumnWidthsTwips([], [], 9360)).toEqual([]);
    expect(computeColumnWidthsTwips([], [TEXT_COL], 9360)).toEqual([9360]);

    const explicit = computeColumnWidthsTwips(
      [0.5, 0.25, 0.25],
      [TEXT_COL, CURRENCY_COL, INTEGER_COL],
      9360,
    );
    expect(explicit).toEqual([4680, 2340, 2340]);

    const weighted = computeColumnWidthsTwips(
      [0, -1],
      [TEXT_COL, CURRENCY_COL, INTEGER_COL, PERCENT_COL],
      9360,
    );
    expect(weighted.length).toBe(4);
    expect(weighted[0]).toBeGreaterThan(weighted[1]);
    expect(weighted.reduce((sum, w) => sum + w, 0)).toBe(9360);

    const secondaryTextCol: CanonicalDocxTableColumn = { ...TEXT_COL, key: 'notes' };
    const equalFormat = computeColumnWidthsTwips([], [PERCENT_COL, PERCENT_COL], 4000);
    expect(equalFormat[0]).toBeGreaterThan(equalFormat[1]);
    expect(computeColumnWidthsTwips([], [CURRENCY_COL, secondaryTextCol], 4000).length).toBe(2);
  });

  it('formats CPA currency cents with first-row and double-ruled total symbol rules', () => {
    expect(
      formatCpaCurrencyCents(null, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: true,
        rowKind: 'data',
        ruleBelow: 'none',
      }),
    ).toBe(ACCOUNTING_NOT_RECORDED);

    expect(
      formatCpaCurrencyCents(2500000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: true,
        rowKind: 'data',
        ruleBelow: 'none',
      }),
    ).toBe('$25,000');

    expect(
      formatCpaCurrencyCents(2500000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: false,
        rowKind: 'data',
        ruleBelow: 'none',
      }),
    ).toBe('25,000');

    expect(
      formatCpaCurrencyCents(2500000, {
        cpaFirstAndTotalCurrencySymbol: true,
        isFirstNumericDataRow: false,
        rowKind: 'total',
        ruleBelow: 'double',
      }),
    ).toBe('$25,000');

    expect(
      formatCpaCurrencyCents(-12345, {
        cpaFirstAndTotalCurrencySymbol: false,
        isFirstNumericDataRow: false,
        rowKind: 'data',
        ruleBelow: 'none',
      }),
    ).toBe('-$123.45');
  });

  it('formats text, currency, integer, percent, and missing cells accurately', () => {
    const baseCtx = {
      isFirstNumericDataRow: true,
      rowKind: 'data' as const,
      ruleBelow: 'none' as const,
    };

    expect(formatAccountingDocxCell(null, TEXT_COL, baseCtx)).toEqual({
      text: '',
      isMissing: false,
    });
    expect(formatAccountingDocxCell('Direct Costs', TEXT_COL, baseCtx)).toEqual({
      text: 'Direct Costs',
      isMissing: false,
    });

    expect(formatAccountingDocxCell('  Pending audit ', CURRENCY_COL, baseCtx)).toEqual({
      text: 'Pending audit',
      isMissing: false,
    });
    expect(formatAccountingDocxCell('   ', CURRENCY_COL, baseCtx)).toEqual({
      text: ACCOUNTING_NOT_RECORDED,
      isMissing: true,
    });
    expect(formatAccountingDocxCell(Number.NaN, INTEGER_COL, baseCtx)).toEqual({
      text: ACCOUNTING_NOT_RECORDED,
      isMissing: true,
    });

    expect(formatAccountingDocxCell(500000, CURRENCY_COL, baseCtx)).toEqual({
      text: '$5,000',
      isMissing: false,
    });
    expect(formatAccountingDocxCell(1425.6, INTEGER_COL, baseCtx)).toEqual({
      text: '1,426',
      isMissing: false,
    });
    expect(formatAccountingDocxCell(87.5, PERCENT_COL, baseCtx)).toEqual({
      text: '87.5%',
      isMissing: false,
    });
  });
});
