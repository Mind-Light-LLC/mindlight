import React, { useMemo } from 'react';
import { GRANT_WORKSPACE_TOKENS } from '../../workspace-v2/grantWorkspaceTokens';
import type { ColumnSchema, RowData } from './brandedGridTypes';
import { GridCell } from './GridCell';
import { parseNumeric, formatTotal, isNumericType } from './gridFormat';

export interface BrandedGridProps {
  columns: ColumnSchema[];
  rows: RowData[];
  /** When false, cells render read-only (e.g. print preview). Defaults true. */
  editable?: boolean;
  /** Optional per-row controls (move/delete) rendered in a trailing column. */
  renderRowControls?: (rowIndex: number) => React.ReactNode;
  /** Commit a single cell edit. Required when editable. */
  onCellChange?: (rowIndex: number, columnKey: string, raw: string) => void;
  /** ISO 4217 code for currency columns. Defaults to USD. */
  currency?: string;
}

/** Compute the column-total for each `totals: true` numeric column. */
function computeTotals(columns: ColumnSchema[], rows: RowData[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const col of columns) {
    if (!col.totals || !isNumericType(col.type)) continue;
    let sum = 0;
    for (const row of rows) sum += parseNumeric(row[col.key]?.raw ?? '');
    totals[col.key] = sum;
  }
  return totals;
}

/**
 * BrandedGrid — a focused, branded spreadsheet for grant data tables.
 *
 * Presentational only: it renders the given columns and rows, edits cells in
 * place (delegated to GridCell), formats currency/number/percent on blur, and
 * shows a totals footer for columns flagged `totals: true`. It performs ZERO
 * data access; the parent (DataTableSectionEditor via useGrantDataTable) owns
 * all persistence and passes mutations down through `onCellChange`.
 *
 * Styling is built entirely from GRANT_WORKSPACE_TOKENS: gold header fill
 * (goldSoft), hairline cell borders (borderSubtle), white doc surface (card),
 * Manrope font. No hardcoded hex, no CSS files, no external grid library.
 */
export function BrandedGrid({
  columns,
  rows,
  editable = true,
  renderRowControls,
  onCellChange,
  currency = 'USD',
}: BrandedGridProps) {
  const totals = useMemo(() => computeTotals(columns, rows), [columns, rows]);
  const hasTotals = columns.some((c) => c.totals && isNumericType(c.type));
  const hasControls = Boolean(renderRowControls);

  if (columns.length === 0) {
    return (
      <div
        data-testid="branded-grid-empty"
        style={{
          padding: 24,
          textAlign: 'center',
          color: GRANT_WORKSPACE_TOKENS.muted,
          fontFamily: GRANT_WORKSPACE_TOKENS.font,
          fontSize: 13,
          border: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
          borderRadius: 8,
          background: GRANT_WORKSPACE_TOKENS.card,
        }}
      >
        No columns yet. Add a column or pick a template to start the table.
      </div>
    );
  }

  return (
    <div
      data-testid="branded-grid"
      style={{
        border: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
        borderRadius: 8,
        overflow: 'hidden',
        boxShadow: GRANT_WORKSPACE_TOKENS.shadowSoft,
        background: GRANT_WORKSPACE_TOKENS.card,
      }}
    >
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          tableLayout: 'fixed',
          fontFamily: GRANT_WORKSPACE_TOKENS.font,
        }}
      >
        <thead>
          <tr data-testid="branded-grid-header">
            {columns.map((col) => (
              <th
                key={col.key}
                data-testid={`grid-header-${col.key}`}
                style={{
                  padding: '10px 10px',
                  textAlign: isNumericType(col.type) ? 'right' : 'left',
                  fontSize: 12,
                  fontWeight: 700,
                  color: GRANT_WORKSPACE_TOKENS.ink,
                  background: GRANT_WORKSPACE_TOKENS.goldSoft,
                  borderRight: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
                  borderBottom: `1px solid ${GRANT_WORKSPACE_TOKENS.borderStrong}`,
                  width: col.width ? `${col.width}px` : undefined,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {col.label}
              </th>
            ))}
            {hasControls && (
              <th
                aria-label="Row controls"
                style={{
                  width: 92,
                  background: GRANT_WORKSPACE_TOKENS.goldSoft,
                  borderBottom: `1px solid ${GRANT_WORKSPACE_TOKENS.borderStrong}`,
                }}
              />
            )}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                data-testid="branded-grid-no-rows"
                colSpan={columns.length + (hasControls ? 1 : 0)}
                style={{
                  padding: 18,
                  textAlign: 'center',
                  color: GRANT_WORKSPACE_TOKENS.muted,
                  fontSize: 13,
                  borderBottom: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
                }}
              >
                No rows yet.
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr key={rowIndex} data-testid={`grid-row-${rowIndex}`}>
                {columns.map((col) => (
                  <GridCell
                    key={col.key}
                    value={row[col.key]?.raw ?? ''}
                    type={col.type}
                    rowIndex={rowIndex}
                    columnKey={col.key}
                    columnLabel={col.label}
                    editable={editable}
                    currency={currency}
                    onCommit={(raw) => onCellChange?.(rowIndex, col.key, raw)}
                  />
                ))}
                {hasControls && (
                  <td
                    style={{
                      padding: '4px 8px',
                      borderBottom: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
                      textAlign: 'center',
                      background: GRANT_WORKSPACE_TOKENS.card,
                    }}
                  >
                    {renderRowControls?.(rowIndex)}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
        {hasTotals && rows.length > 0 && (
          <tfoot>
            <tr data-testid="branded-grid-totals">
              {columns.map((col, i) => {
                const isTotalCol = col.totals && isNumericType(col.type);
                const showLabel = i === 0 && !isTotalCol;
                return (
                  <td
                    key={col.key}
                    data-testid={isTotalCol ? `grid-total-${col.key}` : undefined}
                    style={{
                      padding: '9px 10px',
                      fontSize: 13,
                      fontWeight: 700,
                      textAlign: isNumericType(col.type) ? 'right' : 'left',
                      color: GRANT_WORKSPACE_TOKENS.ink,
                      background: GRANT_WORKSPACE_TOKENS.bgSurface,
                      borderRight: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
                      borderTop: `1px solid ${GRANT_WORKSPACE_TOKENS.borderStrong}`,
                    }}
                  >
                    {isTotalCol
                      ? formatTotal(totals[col.key] ?? 0, col.type, currency)
                      : showLabel
                        ? 'Total'
                        : ''}
                  </td>
                );
              })}
              {hasControls && (
                <td
                  style={{
                    background: GRANT_WORKSPACE_TOKENS.bgSurface,
                    borderTop: `1px solid ${GRANT_WORKSPACE_TOKENS.borderStrong}`,
                  }}
                />
              )}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
