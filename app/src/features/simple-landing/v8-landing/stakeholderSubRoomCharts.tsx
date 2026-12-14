import React from 'react';
import {
  V8Area,
  V8Battery,
  V8Donut,
  V8Funnel,
  V8Meters,
  V8Mini,
  V8Timeline,
  V8WeekBars,
} from '@features/widgets';
import type { CardPage, V8DueKind } from '@features/widgets';

export type CompactCardChart =
  | { kind: 'battery'; months: number; label: string }
  | {
      kind: 'donut';
      rings: ReadonlyArray<{ label: string; pct: number; valueLabel: string }>;
      pace?: number;
    }
  | { kind: 'area'; values: readonly number[]; axis?: readonly string[] }
  | {
      kind: 'timeline';
      items: ReadonlyArray<readonly [string, string, V8DueKind, number]>;
      horizonDays?: number;
      axis?: readonly string[];
    }
  | { kind: 'weekbars'; days: ReadonlyArray<readonly [string, number, boolean]> }
  | {
      kind: 'funnel';
      stages: ReadonlyArray<{ label: string; count: number; amountLabel: string; pct: number }>;
    }
  | { kind: 'mini'; rows: ReadonlyArray<readonly [string, string]> }
  | { kind: 'meters'; rows: ReadonlyArray<readonly [string, number, number, string, string]> };

export function renderCompactCardChart(chart: CompactCardChart): React.ReactNode {
  switch (chart.kind) {
    case 'battery':
      return <V8Battery months={chart.months} exact label={chart.label} />;
    case 'donut':
      return <V8Donut rings={chart.rings} pace={chart.pace} />;
    case 'area':
      return <V8Area v={chart.values} ax={chart.axis} />;
    case 'timeline':
      return (
        <V8Timeline
          items={chart.items}
          horizonDays={chart.horizonDays ?? 30}
          axis={chart.axis ?? ['Now', '2 wks', '4 wks']}
        />
      );
    case 'weekbars':
      return <V8WeekBars days={chart.days} />;
    case 'funnel':
      return <V8Funnel stages={chart.stages} />;
    case 'mini':
      return <V8Mini rows={chart.rows} />;
    case 'meters':
      return <V8Meters tight rows={[...chart.rows]} />;
    default:
      return null;
  }
}

/**
 * Maps a rail tab's canonical hex accent onto the matching V8 chrome `CardPage`
 * so `WorkspaceCardPage` paints the tab's quoted color (for example Committees
 * in orange `#d97706` / `#ea580c` -> `'events'`, Cash in green -> `'finances'`).
 */
export function roomCardPageForAccent(accent: string, fallback: CardPage = 'home'): CardPage {
  const hex = accent.trim().toLowerCase();
  if (hex === '#d97706' || hex === '#ea580c' || hex === '#c2410c' || hex === '#f4703a') {
    return 'events';
  }
  if (hex === '#059669' || hex === '#22c55e' || hex === '#15803d') {
    return 'finances';
  }
  if (hex === '#7c3aed' || hex === '#9b59b6' || hex === '#7e22ce') {
    return 'grants';
  }
  if (hex === '#2563eb' || hex === '#0284c7' || hex === '#0369a1') {
    return 'campaigns';
  }
  if (hex === '#0d9488' || hex === '#0f766e') {
    return 'programs';
  }
  if (hex === '#db2777' || hex === '#be185d') {
    return 'donors';
  }
  if (hex === '#6366f1' || hex === '#4338ca') {
    return 'team';
  }
  if (hex === '#b4820a' || hex === '#d4af37') {
    return 'home';
  }
  return fallback;
}
