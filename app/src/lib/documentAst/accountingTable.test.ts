import { describe, expect, it } from 'vitest';
import {
  ACCOUNTING_NOT_RECORDED,
  buildAccountingTableFromGrid,
  deriveColumnWidthRatios,
  formatAccountingCell,
  formatAccountingCurrencyCents,
  formatAccountingTableRows,
} from './accountingTable';
import type { AccountingTableBlock, AccountingTableColumn } from './types';

describe('accountingTable', () => {
  describe('formatAccountingCurrencyCents', () => {
    it('returns Not recorded for null, undefined, NaN, and Infinity', () => {
      expect(formatAccountingCurrencyCents(null)).toBe(ACCOUNTING_NOT_RECORDED);
      expect(formatAccountingCurrencyCents(undefined)).toBe(ACCOUNTING_NOT_RECORDED);
      expect(formatAccountingCurrencyCents(Number.NaN)).toBe(ACCOUNTING_NOT_RECORDED);
      expect(formatAccountingCurrencyCents(Number.POSITIVE_INFINITY)).toBe(ACCOUNTING_NOT_RECORDED);
    });

    it('formats zero, negative cents, sub-dollar cents, and explicit showCents overrides', () => {
      expect(formatAccountingCurrencyCents(0)).toBe('$0');
      expect(formatAccountingCurrencyCents(-125_50)).toBe('-$125.50');
      expect(formatAccountingCurrencyCents(4_000, { showCents: true })).toBe('$40.00');
      expect(formatAccountingCurrencyCents(4_075, { showCents: false })).toBe('$41');
    });

    it('applies CPA first-row and double-ruled total currency symbol rules', () => {
      expect(
        formatAccountingCurrencyCents(250_000, {
          cpaFirstAndTotalCurrencySymbol: true,
          isFirstNumericDataRow: true,
          rowKind: 'data',
        }),
      ).toBe('$2,500');

      expect(
        formatAccountingCurrencyCents(250_000, {
          cpaFirstAndTotalCurrencySymbol: true,
          isFirstNumericDataRow: false,
          rowKind: 'subtotal',
          ruleBelow: 'single',
        }),
      ).toBe('2,500');

      expect(
        formatAccountingCurrencyCents(500_000, {
          cpaFirstAndTotalCurrencySymbol: true,
          isFirstNumericDataRow: false,
          rowKind: 'total',
          ruleBelow: 'double',
        }),
      ).toBe('$5,000');
    });
  });

  describe('deriveColumnWidthRatios', () => {
    it('handles empty and single-column inputs', () => {
      expect(deriveColumnWidthRatios([])).toEqual([]);
      expect(deriveColumnWidthRatios([{ format: 'text' }])).toEqual([1]);
    });

    it('allocates wider primary text columns, honors widthHint, and breaks equal weights', () => {
      const mixed = deriveColumnWidthRatios([
        { format: 'text' },
        { format: 'currency_cents' },
        { format: 'integer' },
        { format: 'percent' },
      ]);
      expect(mixed).toHaveLength(4);
      expect(mixed.reduce((sum, r) => sum + r, 0)).toBeCloseTo(1, 4);
      expect(mixed[0]).toBeGreaterThan(mixed[1]);

      const hinted = deriveColumnWidthRatios([
        { format: 'text', widthHint: 3 },
        { format: 'currency_cents', widthHint: 1 },
      ]);
      expect(hinted).toEqual([0.75, 0.25]);

      const tieBroken = deriveColumnWidthRatios([{ format: 'integer' }, { format: 'integer' }]);
      expect(tieBroken[0]).toBeGreaterThan(tieBroken[1]);
      expect(tieBroken[0] + tieBroken[1]).toBeCloseTo(1, 4);
    });
  });

  describe('formatAccountingCell & formatAccountingTableRows', () => {
    const textCol: AccountingTableColumn = {
      key: 'label',
      label: 'Item',
      align: 'left',
      format: 'text',
      cpaFirstAndTotalCurrencySymbol: false,
    };
    const intCol: AccountingTableColumn = {
      key: 'count',
      label: 'Count',
      align: 'right',
      format: 'integer',
      cpaFirstAndTotalCurrencySymbol: false,
    };
    const pctCol: AccountingTableColumn = {
      key: 'share',
      label: 'Share',
      align: 'right',
      format: 'percent',
      cpaFirstAndTotalCurrencySymbol: false,
    };

    it('formats text, string overrides, integer rounding, and percent columns', () => {
      const ctx = { isFirstNumericDataRow: true, rowKind: 'data' as const };
      expect(formatAccountingCell(null, textCol, ctx)).toBe('');
      expect(formatAccountingCell('Personnel', textCol, ctx)).toBe('Personnel');
      expect(formatAccountingCell('Pending audit', intCol, ctx)).toBe('Pending audit');
      expect(formatAccountingCell('   ', intCol, ctx)).toBe(ACCOUNTING_NOT_RECORDED);
      expect(formatAccountingCell(null, intCol, ctx)).toBe(ACCOUNTING_NOT_RECORDED);
      expect(formatAccountingCell(1249.6, intCol, ctx)).toBe('1,250');
      expect(formatAccountingCell(87.5, pctCol, ctx)).toBe('87.5%');
    });

    it('renders section_group headers only in column 0 and tracks CPA currency symbols across rows', () => {
      const block: AccountingTableBlock = {
        kind: 'accounting_table',
        columnWidthRatios: [0.65, 0.35],
        columns: [
          textCol,
          {
            key: 'amount',
            label: 'Amount',
            align: 'right',
            format: 'currency_cents',
            cpaFirstAndTotalCurrencySymbol: true,
          },
        ],
        rows: [
          { kind: 'section_group', cells: ['Direct Program Costs', 999] },
          { kind: 'data', cells: ['Unrecorded prior line', null] },
          { kind: 'data', cells: ['Staff salaries', 3_000_000] },
          { kind: 'data', cells: ['Supplies', 500_000] },
          { kind: 'total', cells: ['Total', 3_500_000], ruleAbove: 'single', ruleBelow: 'double' },
        ],
        repeatHeaderOnPageBreak: true,
      };

      expect(formatAccountingTableRows(block)).toEqual([
        ['Direct Program Costs', ''],
        ['Unrecorded prior line', 'Not recorded'],
        ['Staff salaries', '$30,000'],
        ['Supplies', '5,000'],
        ['Total', '$35,000'],
      ]);
    });
  });

  describe('buildAccountingTableFromGrid', () => {
    it('returns null when grid has no columns and builds total rows when configured', () => {
      expect(buildAccountingTableFromGrid({ columns: [], rows: [] })).toBeNull();

      const table = buildAccountingTableFromGrid(
        {
          columns: [
            { key: 'cat', label: 'Category', type: 'text' },
            { key: 'amt', label: 'Budget', type: 'currency', totals: true },
            { key: 'fte', label: 'FTE', type: 'number', totals: true },
            { key: 'pct', label: 'Share', type: 'percent' },
          ],
          rows: [
            {
              cat: { raw: 'Advocacy' },
              amt: { raw: '$1,200.50' },
              fte: { raw: '2' },
              pct: { raw: '60' },
            },
            {
              cat: { raw: 'Intake' },
              amt: { raw: '-' },
              fte: { raw: '1' },
              pct: { raw: '' },
            },
          ],
        },
        'Project Budget',
      );

      expect(table).not.toBeNull();
      expect(table?.caption).toBe('Project Budget');
      expect(table?.rows).toHaveLength(3);
      expect(table?.rows[0]?.cells).toEqual(['Advocacy', 120_050, 2, 60]);
      expect(table?.rows[1]?.cells).toEqual(['Intake', null, 1, null]);
      expect(table?.rows[2]).toEqual({
        kind: 'total',
        cells: ['Total', 120_050, 3, ''],
        ruleAbove: 'single',
        ruleBelow: 'double',
      });
    });
  });
});
