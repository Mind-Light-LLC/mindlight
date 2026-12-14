/**
 * BrandedGrid — shared type contract (Wave 3).
 *
 * These are the explicit jsonb shapes for the `columns` and `rows` columns of
 * `grant_data_tables`. They are the single source of truth for the data-table
 * subsystem: BrandedGrid (presentational), useGrantDataTable (DB I/O), the
 * dataTableTemplates constants, and grantDataTablesApi all build from THESE.
 *
 * No `any`: every cell is a `CellValue` with a `raw` string. Numeric kinds
 * (number, currency, percent) are parsed/formatted from `raw` at render time so
 * the stored value is always a stable, locale-independent string.
 */

/** The kind of value a column holds. Drives formatting and totals. */
export type ColumnType = 'text' | 'number' | 'currency' | 'percent';

/**
 * One column definition. `totals: true` opts the column into the footer totals
 * row (only meaningful for number/currency/percent). `width` is an optional
 * pixel hint for the column; omit to let it size with content.
 */
export interface ColumnSchema {
  key: string;
  label: string;
  type: ColumnType;
  totals?: boolean;
  width?: number;
}

/** A single cell. The raw, unformatted source string the user typed. */
export interface CellValue {
  raw: string;
}

/** A row is a map from column key to its cell value. */
export type RowData = Record<string, CellValue>;

/**
 * The persisted grant data table. Mirrors the `grant_data_tables` row contract.
 * `nonprofit_id` is text (org PK) in the DB; it is not part of the presentational
 * contract and so is omitted here — BrandedGrid only needs columns + rows, and
 * the hook threads tenancy. `updated_by` is the last editor's profile id.
 */
export interface GrantDataTable {
  id: string;
  section_id: string;
  columns: ColumnSchema[];
  rows: RowData[];
  template_key: string | null;
  updated_by: string | null;
}
