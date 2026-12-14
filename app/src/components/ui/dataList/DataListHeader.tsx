import React from 'react';
import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';
import { typography } from '@styles/tokens';
import { isSortable, type DataListColumn, type SortState } from './dataListModel';

export interface DataListHeaderProps<Row, K extends string> {
  columns: readonly DataListColumn<Row, K>[];
  sort: SortState<K>;
  onToggleSort: (key: K) => void;
  /** The workspace accent the active column reads in. A CSS colour, token or hex. */
  accent?: string;
  /** Flex-basis per column, keyed by column key; a missing key means `1 1 auto` for the first column and `0 0 auto` after it. */
  widths?: Partial<Record<K, React.CSSProperties['flex']>>;
  /** Room on the right for a row's chevron or actions, so headers line up with rows. */
  trailingInset?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * The sortable header strip of the one list.
 *
 * Every sortable column shows its affordance at rest (the double chevron), the
 * active column shows its direction in the accent, and each button carries
 * `aria-sort`, which is how a screen reader learns the order of the rows under
 * it. Lifted from the Donors directory, the only table that had it.
 */
export function DataListHeader<Row, K extends string>({
  columns,
  sort,
  onToggleSort,
  accent = 'var(--ml-color-text-primary, #1a1a1a)',
  widths,
  trailingInset = '0',
  className,
  style,
}: DataListHeaderProps<Row, K>): JSX.Element {
  return (
    <div
      role="row"
      className={className}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        padding: `0.5rem ${trailingInset} 0.5rem 1rem`,
        borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        ...style,
      }}
    >
      {columns.map((column, index) => {
        const sortable = isSortable(column);
        const active = sort.by === column.key;
        const align = column.align ?? 'left';
        const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ChevronUp : ChevronDown;
        const labelStyle: React.CSSProperties = {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
          background: 'none',
          border: 'none',
          padding: 0,
          fontFamily: 'inherit',
          fontSize: typography.xs,
          fontWeight: typography.bold,
          textTransform: 'uppercase',
          letterSpacing: typography.wide,
          color: active ? accent : 'var(--ml-color-text-muted, #888)',
          justifyContent: align === 'right' ? 'flex-end' : 'flex-start',
          cursor: sortable ? 'pointer' : 'default',
        };
        return (
          <div
            key={column.key}
            role="columnheader"
            aria-sort={
              sortable
                ? active
                  ? sort.dir === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none'
                : undefined
            }
            style={{
              flex: widths?.[column.key] ?? (index === 0 ? '1 1 auto' : '0 0 auto'),
              textAlign: align,
            }}
          >
            {sortable ? (
              <button type="button" onClick={() => onToggleSort(column.key)} style={labelStyle}>
                {column.label}
                <Icon size={12} aria-hidden style={{ opacity: active ? 1 : 0.55 }} />
              </button>
            ) : (
              <span style={labelStyle}>{column.label}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
