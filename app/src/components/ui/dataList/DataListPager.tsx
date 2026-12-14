import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { radius, typography } from '@styles/tokens';

export interface DataListPagerProps {
  /** 0-based current page, as `useDataList` reports it. */
  page: number;
  totalPages: number;
  /** 1-based, 0 for an empty list. */
  rangeStart: number;
  rangeEnd: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  /** The workspace accent the enabled buttons read in. A CSS colour, token or hex. */
  accent?: string;
  /** What one row is called, for the range line: "donors", "people". Defaults to no noun. */
  noun?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Prev, page indicator, Next, and the honest range line ("Showing 26 to 50 of
 * 214"). Lifted from the Team roster, the only table that had one; the Donors
 * directory carried a second, unlabelled copy and a third table answered the
 * same need with `.slice(0, 50)`.
 *
 * Render it only when `totalPages > 1`; a single page keeps a clean view.
 */
export function DataListPager({
  page,
  totalPages,
  rangeStart,
  rangeEnd,
  total,
  onPrev,
  onNext,
  accent = 'var(--ml-color-text-primary, #1a1a1a)',
  noun,
  className,
  style,
}: DataListPagerProps): JSX.Element {
  const atStart = page <= 0;
  const atEnd = page >= totalPages - 1;
  const buttonStyle = (disabled: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    padding: '0.3rem 0.6rem',
    borderRadius: radius.md,
    border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
    background: 'transparent',
    color: disabled ? 'var(--ml-color-text-muted, #888)' : accent,
    fontFamily: 'inherit',
    fontSize: typography.xs,
    fontWeight: typography.bold,
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled ? 0.6 : 1,
  });
  const labelStyle: React.CSSProperties = {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: 'var(--ml-color-text-muted, #666)',
  };
  return (
    <nav
      aria-label="Pagination"
      className={className}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        flexWrap: 'wrap',
        padding: '0.6rem 1rem',
        borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        ...style,
      }}
    >
      <span style={labelStyle}>
        Showing {rangeStart} to {rangeEnd} of {total}
        {noun ? ` ${noun}` : ''}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <button
          type="button"
          onClick={onPrev}
          disabled={atStart}
          aria-label="Previous page"
          style={buttonStyle(atStart)}
        >
          <ChevronLeft size={13} aria-hidden /> Prev
        </button>
        <span style={labelStyle} aria-live="polite">
          Page {page + 1} of {totalPages}
        </span>
        <button
          type="button"
          onClick={onNext}
          disabled={atEnd}
          aria-label="Next page"
          style={buttonStyle(atEnd)}
        >
          Next <ChevronRight size={13} aria-hidden />
        </button>
      </div>
    </nav>
  );
}
