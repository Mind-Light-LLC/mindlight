/**
 * Data-table templates (Wave 3).
 *
 * Each template is a named column schema a user can apply to a `data_table`
 * section to seed a recognizable funder-format grid (budget, personnel, ...).
 * Applying a template replaces the column set and starts from a single empty
 * row so the grid is immediately editable.
 *
 * At minimum this ships `budget_simple` and `personnel_table`; add more here.
 * Templates are column-shape only — no hardcoded data, no styling.
 */

import type { ColumnSchema } from '../components/BrandedGrid/brandedGridTypes';

/** Stable identifiers persisted in `grant_data_tables.template_key`. */
export type DataTableTemplateKey = 'budget_simple' | 'personnel_table';

/** A pickable template: a key, a human label, and its column schema. */
export interface DataTableTemplate {
  key: DataTableTemplateKey;
  label: string;
  description: string;
  columns: ColumnSchema[];
}

/**
 * Simple line-item budget: category, requested amount, matching/other funds,
 * and a total column. The two money columns and the total opt into the footer
 * totals row.
 */
export const BUDGET_SIMPLE_COLUMNS: ColumnSchema[] = [
  { key: 'line_item', label: 'Line Item', type: 'text', width: 220 },
  { key: 'requested', label: 'Amount Requested', type: 'currency', totals: true },
  { key: 'match', label: 'Matching Funds', type: 'currency', totals: true },
  { key: 'total', label: 'Total Cost', type: 'currency', totals: true },
];

/**
 * Personnel table: role, name, FTE allocation (percent), and salary charged to
 * the grant. The percent and salary columns total in the footer.
 */
export const PERSONNEL_TABLE_COLUMNS: ColumnSchema[] = [
  { key: 'role', label: 'Role / Title', type: 'text', width: 200 },
  { key: 'name', label: 'Name', type: 'text', width: 160 },
  { key: 'fte', label: 'FTE %', type: 'percent', totals: true },
  { key: 'salary', label: 'Salary Charged', type: 'currency', totals: true },
];

/** All templates, in picker order. */
export const DATA_TABLE_TEMPLATES: DataTableTemplate[] = [
  {
    key: 'budget_simple',
    label: 'Simple Budget',
    description: 'Line items with requested, matching, and total columns.',
    columns: BUDGET_SIMPLE_COLUMNS,
  },
  {
    key: 'personnel_table',
    label: 'Personnel',
    description: 'Roles, names, FTE allocation, and salary charged to the grant.',
    columns: PERSONNEL_TABLE_COLUMNS,
  },
];

/** Look up a template's column schema by key. Returns null for unknown keys. */
export function templateColumns(key: string | null): ColumnSchema[] | null {
  const found = DATA_TABLE_TEMPLATES.find((t) => t.key === key);
  return found ? found.columns : null;
}
