import React from 'react';
import { motion } from 'framer-motion';
import { type LucideIcon } from 'lucide-react';
import { colors } from '@styles/tokens';
import { StatTile } from '@components/ui';

import { FINANCIAL_NEUTRAL_SURFACE } from '../theme/financialGlassTheme';
/** Financial Management's one accent. Tiles use it unless told otherwise. */
const WORKSPACE_ACCENT = colors.financialManagementAccent;

const SURFACE_SHADOW = '0 1px 2px rgba(15, 23, 42, 0.04), 0 6px 16px rgba(15, 23, 42, 0.04)';
const SURFACE_SHADOW_HOVER = '0 2px 4px rgba(15, 23, 42, 0.05), 0 14px 30px rgba(15, 23, 42, 0.07)';

/**
 * Tile grounds.
 *
 * `default` was a hardcoded `#ffffff`. Every finance tile built on Surface
 * therefore stayed a white card when the scene went dark, which is the single
 * reason Month Spend, Pending Bills and Program Ratio read as pasted-on
 * rectangles at night. Reading the theme variable makes them flip with the
 * scene; the hex stays as the fallback for any context that has not defined it.
 *
 * The tinted tones are already translucent, so they compose over whichever
 * ground is underneath and need no dark variant.
 */
const SURFACE_TONES = {
  default: FINANCIAL_NEUTRAL_SURFACE.background,
  gold: 'rgba(34, 197, 94, 0.06)',
  alert: 'rgba(220, 38, 38, 0.05)',
};

/**
 * A shadow that reads on a light ground disappears on a dark one, so the tile
 * loses its edge entirely. A hairline border carries the definition instead,
 * and it is theme-aware, so it does the work in both.
 */
const SURFACE_BORDER = '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.06))';

interface SurfaceProps {
  children: React.ReactNode;
  tone?: 'default' | 'gold' | 'alert';
  padding?: string;
  interactive?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

/** Flat content tile: soft elevation, no hard border, so tiles read as part of the window. */
export const Surface = ({
  children,
  tone = 'default',
  padding = '1.5rem',
  interactive = false,
  onClick,
  style,
}: SurfaceProps) => {
  return (
    <motion.div
      whileHover={interactive ? { y: -3, boxShadow: SURFACE_SHADOW_HOVER } : undefined}
      onClick={onClick}
      style={{
        background: SURFACE_TONES[tone],
        border: SURFACE_BORDER,
        borderRadius: '20px',
        boxShadow: SURFACE_SHADOW,
        padding,
        cursor: onClick ? 'pointer' : 'default',
        ...style,
      }}
    >
      {children}
    </motion.div>
  );
};

interface StatCardProps {
  label: string;
  value: string;
  subValue?: string;
  icon: LucideIcon;
  /**
   * Icon hue. Optional on purpose: left off, the tile uses the workspace
   * accent. Passing a different hue per tile made Month Spend blue, Pending
   * Bills red and Program Ratio green, which encoded nothing and spent the
   * meaning red should carry. Use `alert` for genuine attention instead.
   */
  color?: string;
  trend?: number;
  alert?: boolean;
  onClick?: () => void;
  /**
   * "Where does this number come from?" affordance, rendered beside the label.
   * A figure a board will act on should be able to explain itself in place.
   */
  explain?: React.ReactNode;
}

export const StatCard = ({
  label,
  value,
  subValue,
  icon,
  color = WORKSPACE_ACCENT,
  trend = undefined,
  alert = false,
  onClick = undefined,
  explain = undefined,
}: StatCardProps) => (
  // An adapter over the ONE StatTile. This file used to draw the tile itself on
  // a Surface whose `default` tone was a literal '#ffffff', which is why every
  // finance tile stayed a white card in the evening scene. The shared tile takes
  // its ground from the glass kit, whose vars are defined at :root AND per scene.
  <StatTile
    icon={icon}
    label={label}
    value={value}
    subValue={subValue}
    detail={explain}
    accent={color}
    trend={trend}
    alert={alert}
    onClick={onClick}
  />
);
