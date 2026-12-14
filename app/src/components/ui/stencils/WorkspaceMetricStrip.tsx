import React from 'react';
import { StatTile, type StatTileProps } from '../StatTile';

/**
 * Canonical Workspace Metric Strip Stencil (`WorkspaceMetricStrip`).
 *
 * Composes `StatTile` into a single responsive KPI strip per `00-foundation.md`
 * ("Max one KPI strip per screen and it never sits between the user and the
 * primary content"). Enforces a default cap of 4 tiles so a metric strip never
 * bloats into an un-scannable wall of numbers, and preserves `StatTile`'s
 * honest null handling (`No data yet`) and loading state.
 *
 * Scene-native via `StatTile` (`--ml-glass-*` and `--ml-color-*`). No `any`,
 * no em dashes.
 */

export interface WorkspaceMetricItem extends Omit<StatTileProps, 'density' | 'accent'> {
  readonly id: string;
  readonly accent?: string;
}

export interface WorkspaceMetricStripProps {
  /** Metric items to render (capped at `maxItems`, default 4). */
  readonly items: readonly WorkspaceMetricItem[];
  /** Workspace accent applied to tiles that do not specify an item-level accent. */
  readonly accent?: string;
  /** Visual density: `card` (default glass cards) or `strip` (compact inline row). */
  readonly density?: 'card' | 'strip';
  /** When true, marks all tiles in the strip as loading. */
  readonly loading?: boolean;
  /** Maximum tiles rendered in the strip (defaults to 4 per design constitution). */
  readonly maxItems?: number;
  readonly ariaLabel?: string;
  readonly 'data-testid'?: string;
}

export const WorkspaceMetricStrip: React.FC<WorkspaceMetricStripProps> = ({
  items,
  accent,
  density = 'card',
  loading = false,
  maxItems = 4,
  ariaLabel = 'Key workspace metrics',
  'data-testid': testId = 'workspace-metric-strip',
}) => {
  const visibleItems = items.slice(0, Math.max(1, maxItems));
  if (visibleItems.length === 0) return null;

  return (
    <section
      aria-label={ariaLabel}
      data-testid={testId}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: density === 'strip' ? '1.25rem' : '0.85rem',
        width: '100%',
      }}
    >
      {visibleItems.map(({ id, accent: itemAccent, loading: itemLoading, ...tileProps }) => (
        <StatTile
          key={id}
          {...tileProps}
          accent={itemAccent ?? accent}
          density={density}
          loading={loading || itemLoading}
          data-testid={tileProps['data-testid'] ?? `workspace-metric-${id}`}
        />
      ))}
    </section>
  );
};
