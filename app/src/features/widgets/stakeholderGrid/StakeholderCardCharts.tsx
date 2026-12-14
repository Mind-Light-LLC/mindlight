import React from 'react';
import styles from './stakeholderGrid.module.css';

export interface StakeholderDonutSlice {
  label: string;
  value: number;
  displayValue: string;
}

export interface StakeholderDonutChartProps {
  slices: readonly StakeholderDonutSlice[];
  ariaLabel: string;
}

const SLICE_STROKES = [
  'var(--v8-accent)',
  'var(--v8-ink)',
  'var(--v8-series-2)',
  'var(--v8-series-3)',
] as const;

export function StakeholderDonutChart({
  slices,
  ariaLabel,
}: StakeholderDonutChartProps): React.ReactElement {
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.value), 0);
  const safeTotal = total > 0 ? total : 1;
  let offset = 0;

  return (
    <div className={styles.donutWrap}>
      <svg
        width={64}
        height={64}
        viewBox="0 0 44 44"
        role="img"
        aria-label={ariaLabel}
        data-testid="stakeholder-donut-chart"
      >
        <circle cx={22} cy={22} r={16} fill="none" stroke="var(--v8-border)" strokeWidth={6} />
        {slices.map((slice, idx) => {
          const pct = (Math.max(0, slice.value) / safeTotal) * 100;
          const dashOffset = -offset;
          offset += pct;
          return (
            <circle
              key={slice.label}
              cx={22}
              cy={22}
              r={16}
              fill="none"
              pathLength={100}
              stroke={SLICE_STROKES[idx % SLICE_STROKES.length]}
              strokeWidth={6}
              strokeDasharray={`${pct} ${100 - pct}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 22 22)"
            />
          );
        })}
      </svg>
      <div className={styles.donutLegend}>
        {slices.map((slice, idx) => (
          <div key={slice.label} className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{ background: SLICE_STROKES[idx % SLICE_STROKES.length] }}
              aria-hidden="true"
            />
            <span>{slice.label}</span>
            <b>{slice.displayValue}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface StakeholderBarGroup {
  label: string;
  primary: number;
  secondary?: number;
}

export interface StakeholderGroupedBarChartProps {
  groups: readonly StakeholderBarGroup[];
  ariaLabel: string;
}

export function StakeholderGroupedBarChart({
  groups,
  ariaLabel,
}: StakeholderGroupedBarChartProps): React.ReactElement {
  const maxVal = Math.max(1, ...groups.flatMap((g) => [g.primary, g.secondary ?? 0]));
  const colWidth = 100 / Math.max(1, groups.length);

  return (
    <div className={styles.chartBox}>
      <svg
        width="100%"
        height={62}
        viewBox="0 0 100 44"
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
        data-testid="stakeholder-grouped-bar-chart"
      >
        {groups.map((group, idx) => {
          const xBase = idx * colWidth + colWidth * 0.16;
          const barW = group.secondary !== undefined ? colWidth * 0.3 : colWidth * 0.62;
          const h1 = Math.max(2, (Math.max(0, group.primary) / maxVal) * 38);
          const h2 =
            group.secondary !== undefined
              ? Math.max(2, (Math.max(0, group.secondary) / maxVal) * 38)
              : 0;
          return (
            <g key={`${group.label}-${idx}`}>
              <rect
                x={xBase}
                y={42 - h1}
                width={barW}
                height={h1}
                rx={1.5}
                fill="var(--v8-accent)"
              />
              {group.secondary !== undefined ? (
                <rect
                  x={xBase + barW + colWidth * 0.08}
                  y={42 - h2}
                  width={barW}
                  height={h2}
                  rx={1.5}
                  fill="var(--v8-ink)"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.68rem',
          fontWeight: 700,
        }}
      >
        {groups.map((group, idx) => (
          <span key={`${group.label}-${idx}`}>{group.label}</span>
        ))}
      </div>
    </div>
  );
}

export interface StakeholderSparklineChartProps {
  points: readonly number[];
  ariaLabel: string;
}

export function StakeholderSparklineChart({
  points,
  ariaLabel,
}: StakeholderSparklineChartProps): React.ReactElement {
  const safePoints = points.length >= 2 ? points : [0, points[0] ?? 0];
  const min = Math.min(...safePoints);
  const max = Math.max(...safePoints);
  const range = max - min || 1;
  const coords = safePoints.map((value, idx) => {
    const x = (idx / (safePoints.length - 1)) * 100;
    const y = 36 - ((value - min) / range) * 30;
    return [x, y] as const;
  });
  const linePath = coords
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L100,40 L0,40 Z`;
  const last = coords[coords.length - 1] ?? [100, 20];

  return (
    <svg
      width="100%"
      height={48}
      viewBox="0 0 100 42"
      preserveAspectRatio="none"
      role="img"
      aria-label={ariaLabel}
      data-testid="stakeholder-sparkline-chart"
    >
      <path d={areaPath} fill="var(--v8-accent-soft)" />
      <path
        d={linePath}
        fill="none"
        stroke="var(--v8-accent)"
        strokeWidth={2.2}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r={2.8} fill="var(--v8-ink)" />
    </svg>
  );
}

export interface StakeholderAllocationItem {
  label: string;
  current: number;
  max: number;
  formatted: string;
}

export interface StakeholderAllocationBarsProps {
  items: readonly StakeholderAllocationItem[];
}

export function StakeholderAllocationBars({
  items,
}: StakeholderAllocationBarsProps): React.ReactElement {
  return (
    <div className={styles.allocList} data-testid="stakeholder-allocation-bars">
      {items.map((item) => {
        const pct = Math.min(
          100,
          Math.max(0, Math.round((item.current / Math.max(1, item.max)) * 100)),
        );
        return (
          <div key={item.label} className={styles.allocRow}>
            <div className={styles.allocHeader}>
              <span>{item.label}</span>
              <span>{item.formatted}</span>
            </div>
            <div className={styles.allocTrack}>
              <div className={styles.allocFill} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
