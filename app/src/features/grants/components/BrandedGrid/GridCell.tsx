import React, { useState, useCallback } from 'react';
import { GRANT_WORKSPACE_TOKENS } from '../../workspace-v2/grantWorkspaceTokens';
import type { ColumnType } from './brandedGridTypes';
import { formatDisplay, isNumericType } from './gridFormat';

export interface GridCellProps {
  value: string;
  type: ColumnType;
  rowIndex: number;
  columnKey: string;
  columnLabel: string;
  editable: boolean;
  /** Commit a new raw value (called on blur when the value changed). */
  onCommit: (raw: string) => void;
  currency?: string;
}

/**
 * GridCell — one editable spreadsheet cell.
 *
 * While focused it shows the raw string in an input; on blur it commits (only
 * if changed) and renders the formatted display (currency/number/percent).
 * Numeric cells right-align. Purely presentational: it calls `onCommit` and
 * never touches the DB.
 */
export function GridCell({
  value,
  type,
  rowIndex,
  columnKey,
  columnLabel,
  editable,
  onCommit,
  currency = 'USD',
}: GridCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const numeric = isNumericType(type);

  const handleFocus = useCallback(() => {
    setDraft(value);
    setEditing(true);
  }, [value]);

  const handleBlur = useCallback(() => {
    setEditing(false);
    if (draft !== value) onCommit(draft);
  }, [draft, value, onCommit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.currentTarget.blur();
      } else if (e.key === 'Escape') {
        setDraft(value);
        setEditing(false);
        e.currentTarget.blur();
      }
    },
    [value],
  );

  const cellStyle: React.CSSProperties = {
    padding: '8px 10px',
    borderRight: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
    borderBottom: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
    fontSize: 13,
    fontFamily: GRANT_WORKSPACE_TOKENS.font,
    color: GRANT_WORKSPACE_TOKENS.ink,
    textAlign: numeric ? 'right' : 'left',
    background: GRANT_WORKSPACE_TOKENS.card,
    verticalAlign: 'middle',
  };

  if (!editable) {
    return (
      <td data-testid={`grid-cell-${rowIndex}-${columnKey}`} style={cellStyle}>
        {formatDisplay(value, type, currency)}
      </td>
    );
  }

  return (
    <td data-testid={`grid-cell-${rowIndex}-${columnKey}`} style={{ ...cellStyle, padding: 0 }}>
      {editing ? (
        <input
          data-testid={`grid-cell-input-${rowIndex}-${columnKey}`}
          aria-label={`${columnLabel} row ${rowIndex + 1}`}
          value={draft}
          autoFocus
          inputMode={numeric ? 'decimal' : 'text'}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            border: `1px solid ${GRANT_WORKSPACE_TOKENS.gold}`,
            outline: 'none',
            padding: '7px 9px',
            fontSize: 13,
            fontFamily: GRANT_WORKSPACE_TOKENS.font,
            color: GRANT_WORKSPACE_TOKENS.ink,
            textAlign: numeric ? 'right' : 'left',
            background: GRANT_WORKSPACE_TOKENS.card,
          }}
        />
      ) : (
        <button
          type="button"
          data-testid={`grid-cell-display-${rowIndex}-${columnKey}`}
          onFocus={handleFocus}
          onClick={handleFocus}
          aria-label={`Edit ${columnLabel} row ${rowIndex + 1}`}
          style={{
            all: 'unset',
            display: 'block',
            width: '100%',
            boxSizing: 'border-box',
            padding: '8px 10px',
            cursor: 'text',
            minHeight: 18,
            textAlign: numeric ? 'right' : 'left',
            fontSize: 13,
            fontFamily: GRANT_WORKSPACE_TOKENS.font,
            color: value.trim() ? GRANT_WORKSPACE_TOKENS.ink : GRANT_WORKSPACE_TOKENS.muted,
          }}
        >
          {formatDisplay(value, type, currency) || '—'}
        </button>
      )}
    </td>
  );
}
