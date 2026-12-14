import React from 'react';
import { accentGlass } from '@styles/accentGlass';
import type { GlassTier } from '@styles/tokens.glass';
import { GlassChrome, GlassOverlay, GlassPanel, type GlassSurfaceProps } from './GlassSurfaces';

/**
 * THE canonical content card of the glass kit.
 *
 * One card standard for every workspace surface. Replaces the three-way split
 * between raw GlassPanel usage, MlGlassPanel, and Card variant="glass", plus
 * the bespoke inline card recipes the workspace audits found.
 *
 * Built on the existing GlassSurfaces tiers (not a parallel implementation):
 * tier picks the material, and an optional per-workspace accent is layered on
 * via accentGlass (tinted border + glow over neutral glass, never an
 * accent-colored background). Scene dark mode is inherited for free because
 * every value is a --ml-glass-* custom property.
 */

export interface GlassCardProps extends GlassSurfaceProps {
  /** Glass material tier; cards default to the quiet surface tier. */
  tier?: GlassTier;
  /**
   * Workspace accent hex (e.g. Grants `#9B59B6`). Applied via accentGlass as a
   * tinted border and glow; invalid or missing values fall back to neutral.
   */
  accent?: string | null;
}

const TIER_COMPONENT: Record<GlassTier, (props: GlassSurfaceProps) => JSX.Element> = {
  surface: GlassPanel,
  chrome: GlassChrome,
  overlay: GlassOverlay,
};

export function GlassCard({
  tier = 'surface',
  accent,
  style,
  ...rest
}: GlassCardProps): JSX.Element {
  const Surface = TIER_COMPONENT[tier];
  const mergedStyle: React.CSSProperties | undefined = accent
    ? { ...accentGlass(accent, tier), ...style }
    : style;
  return <Surface {...rest} style={mergedStyle} />;
}
