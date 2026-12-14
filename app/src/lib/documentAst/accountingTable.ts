import type {
  AccountingCellRawValue,
  AccountingColumnFormat,
  AccountingRowKind,
  AccountingRuleBelow,
  AccountingTableBlock,
  AccountingTableColumn,
  AccountingTableRow,
} from './types';

export const ACCOUNTING_NOT_RECORDED = 'Not recorded';

export interface FormatAccountingCurrencyOptions {
  /**
   * When true, applies CPA schedule typography: prints `$` only on the first
   * numeric data row in a column and on double-ruled total rows (`ruleBelow: 'double'`).
   * When false or omitted, prints `$` on every numeric currency cell.
   */
  cpaFirstAndTotalCurrencySymbol?: boolean;
  /** True for the first numeric `data` row encountered in this column. */
  isFirstNumericDataRow?: boolean;
  rowKind?: AccountingRowKind;
  ruleBelow?: AccountingRuleBelow;
  /** Explicit cent decimals toggle. Defaults to true only when sub-dollar cents exist. */
  showCents?: boolean;
}

/**
 * Format an integer-cents amount for accounting schedules and financial tables.
 * Missing values (`null`, `undefined`, `NaN`) always print `"Not recorded"`,
 * never `$0`. Genuine zero (`0`) prints as a numeric zero claim.
 */
export function formatAccountingCurrencyCents(
  cents: number | null | undefined,
  options: FormatAccountingCurrencyOptions = {},
): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return ACCOUNTING_NOT_RECORDED;
  }

  const roundedCents = Math.round(cents);
  const absCents = Math.abs(roundedCents);
  const hasSubDollarCents = absCents % 100 !== 0;
  const showDecimals = options.showCents ?? hasSubDollarCents;

  const isDoubleRuledTotal =
    options.ruleBelow === 'double' &&
    (options.rowKind === 'total' || options.rowKind === undefined);

  const showCurrencySymbol = options.cpaFirstAndTotalCurrencySymbol
    ? Boolean(options.isFirstNumericDataRow) || isDoubleRuledTotal
    : true;

  const dollars = absCents / 100;
  const digits = dollars.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });

  const sign = roundedCents < 0 ? '-' : '';
  const symbol = showCurrencySymbol ? '$' : '';
  return `${sign}${symbol}${digits}`;
}

export interface ColumnWidthInput {
  format: AccountingColumnFormat;
  widthHint?: number;
}

function baseColumnWeight(col: ColumnWidthInput, index: number): number {
  if (typeof col.widthHint === 'number' && Number.isFinite(col.widthHint) && col.widthHint > 0) {
    return col.widthHint;
  }
  if (index === 0 && col.format === 'text') return 2.4;
  if (col.format === 'currency_cents') return 1.1;
  if (col.format === 'integer') return 0.95;
  if (col.format === 'percent') return 0.85;
  return 1.25;
}

/**
 * Derive explicit column width ratios summing to 1.0. Multi-column tables give
 * primary description columns wider allocation than numeric columns and never
 * degenerate to forced equal-width (`1 / N`) ratios.
 */
export function deriveColumnWidthRatios(columns: readonly ColumnWidthInput[]): number[] {
  if (columns.length === 0) return [];
  if (columns.length === 1) return [1];

  const weights = columns.map((col, idx) => baseColumnWeight(col, idx));
  const allEqual = weights.every((w) => Math.abs(w - weights[0]) < 1e-6);
  if (allEqual) {
    weights[0] = weights[0] * 1.45;
  }

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  const ratios: number[] = [];
  let runningSum = 0;

  for (let i = 0; i < weights.length - 1; i++) {
    const rounded = Number((weights[i] / totalWeight).toFixed(4));
    ratios.push(rounded);
    runningSum += rounded;
  }
  ratios.push(Number((1 - runningSum).toFixed(4)));
  return ratios;
}

export function formatAccountingCell(
  raw: AccountingCellRawValue,
  column: AccountingTableColumn,
  context: {
    isFirstNumericDataRow: boolean;
    rowKind: AccountingRowKind;
    ruleBelow?: AccountingRuleBelow;
  },
): string {
  if (column.format === 'text') {
    return raw === null || raw === undefined ? '' : String(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : ACCOUNTING_NOT_RECORDED;
  }
  if (raw === null || raw === undefined || !Number.isFinite(raw)) {
    return ACCOUNTING_NOT_RECORDED;
  }
  if (column.format === 'currency_cents') {
    return formatAccountingCurrencyCents(raw, {
      cpaFirstAndTotalCurrencySymbol: column.cpaFirstAndTotalCurrencySymbol,
      isFirstNumericDataRow: context.isFirstNumericDataRow,
      rowKind: context.rowKind,
      ruleBelow: context.ruleBelow,
    });
  }
  if (column.format === 'percent') {
    return `${raw.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  }
  return Math.round(raw).toLocaleString('en-US');
}

/**
 * Format every row in an `AccountingTableBlock`, tracking the first numeric
 * `data` row per column so CPA currency symbols appear only on the first
 * numeric data row and double-ruled total rows.
 */
export function formatAccountingTableRows(block: AccountingTableBlock): string[][] {
  const seenNumericInCol = block.columns.map(() => false);

  return block.rows.map((row) =>
    block.columns.map((col, colIndex) => {
      const cell = row.cells[colIndex] ?? null;
      if (row.kind === 'section_group') {
        return colIndex === 0 && cell !== null ? String(cell) : '';
      }

      const isNumericDataCell =
        row.kind === 'data' && typeof cell === 'number' && Number.isFinite(cell);
      const isFirstNumericDataRow = isNumericDataCell && !seenNumericInCol[colIndex];
      if (isFirstNumericDataRow) {
        seenNumericInCol[colIndex] = true;
      }

      return formatAccountingCell(cell, col, {
        isFirstNumericDataRow,
        rowKind: row.kind,
        ruleBelow: row.ruleBelow,
      });
    }),
  );
}

export interface GrantGridColumnInput {
  key: string;
  label: string;
  type: 'text' | 'number' | 'currency' | 'percent';
  totals?: boolean;
  width?: number;
}

export interface GrantGridTableInput {
  columns: readonly GrantGridColumnInput[];
  rows: readonly Record<string, { raw: string }>[];
}

function parseGridNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapGridFormat(type: GrantGridColumnInput['type']): AccountingColumnFormat {
  if (type === 'currency') return 'currency_cents';
  if (type === 'percent') return 'percent';
  if (type === 'number') return 'integer';
  return 'text';
}

/** Convert a BrandedGrid / PdfDataTable section into a CPA `AccountingTableBlock`. */
export function buildAccountingTableFromGrid(
  grid: GrantGridTableInput,
  caption?: string | null,
): AccountingTableBlock | null {
  if (!grid.columns || grid.columns.length === 0) return null;

  const columns: AccountingTableColumn[] = grid.columns.map((c) => {
    const format = mapGridFormat(c.type);
    return {
      key: c.key,
      label: c.label,
      align: format === 'text' ? 'left' : 'right',
      format,
      cpaFirstAndTotalCurrencySymbol: format === 'currency_cents',
    };
  });

  const columnWidthRatios = deriveColumnWidthRatios(
    columns.map((c, idx) => ({ format: c.format, widthHint: grid.columns[idx]?.width })),
  );

  const rows: AccountingTableRow[] = grid.rows.map((row) => ({
    kind: 'data',
    cells: grid.columns.map((col): AccountingCellRawValue => {
      const raw = row[col.key]?.raw ?? '';
      if (col.type === 'text') return raw;
      const n = parseGridNumber(raw);
      if (n === null) return null;
      return col.type === 'currency' ? Math.round(n * 100) : n;
    }),
  }));

  const hasTotals = grid.columns.some((c) => c.totals && c.type !== 'text');
  if (hasTotals && grid.rows.length > 0) {
    const totalCells: AccountingCellRawValue[] = grid.columns.map((col, idx) => {
      if (col.totals && col.type !== 'text') {
        const nums = grid.rows
          .map((r) => parseGridNumber(r[col.key]?.raw ?? ''))
          .filter((v): v is number => v !== null);
        const sum = nums.reduce((acc, v) => acc + v, 0);
        return col.type === 'currency' ? Math.round(sum * 100) : sum;
      }
      return idx === 0 ? 'Total' : '';
    });
    rows.push({ kind: 'total', cells: totalCells, ruleAbove: 'single', ruleBelow: 'double' });
  }

  return {
    kind: 'accounting_table',
    caption: caption ?? null,
    columnWidthRatios,
    columns,
    rows,
    repeatHeaderOnPageBreak: true,
  };
}
