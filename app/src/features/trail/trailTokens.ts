import { colors, radius, shadows, typography } from '@styles/tokens';
import type { TrailLaneId } from './types';

/** Per-lane accent hex, reusing established workspace per-domain accents. */
export const TRAIL_LANE_ACCENT: Record<TrailLaneId, string> = {
  // Development maps to the Grants pipeline (purple) in product chrome.
  development: '#9B59B6',
  // Finances reuses the Financial Management accent (emerald), kept aligned
  // across UI and assistant chrome via the token source.
  finances: colors.financialManagementAccent,
  // Programs reuses its distinct emerald workspace accent.
  programs: colors.successDark,
};

/** Human labels for each lane gutter. */
export const TRAIL_LANE_LABEL: Record<TrailLaneId, string> = {
  development: 'Development',
  finances: 'Finances',
  programs: 'Programs',
};

/** Layout spacing, all sourced from token radii/typography where applicable. */
export const TRAIL_LAYOUT = {
  laneGutterWidth: 168,
  laneMinHeight: 132,
  laneGap: 16,
  nodeWidth: 184,
  nodeWidthDense: 152,
  nodeRadius: radius.lg,
  nodeShadow: shadows.sm,
  axisHeight: 44,
  canvasMinWidth: 760,
  fontFamily: typography.family,
} as const;

/** Opacity applied to nodes and threads outside the lifted lineage. */
export const TRAIL_DIM_OPACITY = 0.24;
