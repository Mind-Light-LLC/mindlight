import React, { useEffect, useState } from 'react';
import { mediaBelow, type BreakpointName } from '@styles/breakpoints';

/**
 * Canonical Workspace Split Pane Stencil (`WorkspaceSplitPane`).
 *
 * Enforces `00-foundation.md`: "One primary region per screen; secondary
 * content is visually subordinate (narrower column, smaller type, or behind
 * progressive disclosure)" and DR-009 (responsive breakpoints on the 5-step
 * scale `360 | 640 | 768 | 1024 | 1280` with no horizontal overflow at 360px).
 *
 * Above `collapseBelow` (defaults to `lg` = 1024px), renders a two-column CSS
 * grid (`minmax(0, 1fr)` primary + fixed/flexible secondary width). Below
 * `collapseBelow`, stacks into a single column.
 *
 * No `any`, no em dashes.
 */

export interface WorkspaceSplitPaneProps {
  /** Primary workspace region (takes the main column). */
  readonly primary: React.ReactNode;
  /** Subordinate secondary rail/inspector region. When null/undefined, renders single-column. */
  readonly secondary?: React.ReactNode;
  /** Width of the secondary column on desktop (defaults to `'340px'`). */
  readonly secondaryWidth?: string;
  /** Breakpoint from `@styles/breakpoints` below which the split stacks (defaults to `'lg'`). */
  readonly collapseBelow?: BreakpointName;
  /** Which side the secondary column sits on when side-by-side (defaults to `'right'`). */
  readonly secondaryPosition?: 'left' | 'right';
  /** Gap between columns/rows (defaults to `'1.25rem'`). */
  readonly gap?: string;
  /** When true, keeps the secondary column sticky at top on desktop. */
  readonly stickySecondary?: boolean;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly 'data-testid'?: string;
}

function useBelowBreakpoint(bp: BreakpointName): boolean {
  const query = mediaBelow(bp);
  const [below, setBelow] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setBelow(e.matches);
    setBelow(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return below;
}

export const WorkspaceSplitPane: React.FC<WorkspaceSplitPaneProps> = ({
  primary,
  secondary,
  secondaryWidth = '340px',
  collapseBelow = 'lg',
  secondaryPosition = 'right',
  gap = '1.25rem',
  stickySecondary = false,
  className,
  style,
  'data-testid': testId = 'workspace-split-pane',
}) => {
  const isStacked = useBelowBreakpoint(collapseBelow);
  const hasSecondary = secondary !== null && secondary !== undefined && secondary !== false;

  const gridTemplateColumns =
    !hasSecondary || isStacked
      ? 'minmax(0, 1fr)'
      : secondaryPosition === 'left'
        ? `${secondaryWidth} minmax(0, 1fr)`
        : `minmax(0, 1fr) ${secondaryWidth}`;

  const primaryNode = (
    <div data-testid={`${testId}-primary`} style={{ minWidth: 0 }}>
      {primary}
    </div>
  );

  const secondaryNode = hasSecondary ? (
    <aside
      data-testid={`${testId}-secondary`}
      style={{
        minWidth: 0,
        ...(stickySecondary && !isStacked
          ? { position: 'sticky', top: '1rem', alignSelf: 'start' }
          : {}),
      }}
    >
      {secondary}
    </aside>
  ) : null;

  return (
    <div
      className={className}
      data-testid={testId}
      data-layout={!hasSecondary ? 'single' : isStacked ? 'stacked' : 'split'}
      style={{
        display: 'grid',
        gridTemplateColumns,
        gap,
        alignItems: 'start',
        width: '100%',
        ...style,
      }}
    >
      {secondaryPosition === 'left' && !isStacked ? (
        <>
          {secondaryNode}
          {primaryNode}
        </>
      ) : (
        <>
          {primaryNode}
          {secondaryNode}
        </>
      )}
    </div>
  );
};
