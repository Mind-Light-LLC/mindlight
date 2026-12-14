/**
 * Per-accent theming layer on top of the workspace glass kit (`tokens.glass.ts`).
 *
 * The glass kit defines three neutral material tiers (chrome, surface, overlay).
 * `accentGlass` keeps that neutral material and layers a per-workspace accent as
 * a tinted border, a glow, and the tier's inner highlight, so each tab reads in
 * its own color without an accent-colored background. Warm paper stays the base.
 *
 * Pure: returns a `CSSProperties` object and never mutates input. Falls back to
 * the neutral tier when the accent is missing or invalid, so it never emits an
 * invalid CSS value (spec Edge case).
 */
import type { CSSProperties } from 'react';

import { glass, type GlassTier } from './tokens.glass';

type Rgb = { r: number; g: number; b: number };

/** Parse `#rgb` or `#rrggbb` into channels; null on anything else. */
function parseHex(hex: string): Rgb | null {
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return null;
  let body = match[1];
  if (body.length === 3) {
    body = body
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const value = Number.parseInt(body, 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Default accent intensity per tier. Surfaces read quietest; overlays strongest.
 * Chrome stays neutral here by design: headers and rails take their accent from a
 * left spine the caller adds, not from a tinted border, to avoid a heavy frame.
 */
const ACCENT_BY_TIER: Record<GlassTier, { border: number; glow: number; glowSpread: string }> = {
  chrome: { border: 0, glow: 0, glowSpread: '0 12px 32px' },
  surface: { border: 0.22, glow: 0.13, glowSpread: '0 8px 24px' },
  overlay: { border: 0.26, glow: 0.16, glowSpread: '0 18px 48px' },
};

export interface AccentGlassOptions {
  /** Override the per-tier accent border alpha (0 disables the accent border). */
  borderAlpha?: number;
  /** Override the per-tier accent glow alpha (0 disables the accent glow). */
  glowAlpha?: number;
}

/** Neutral glass for a tier, with no accent. */
export function neutralGlass(tier: GlassTier = 'surface'): CSSProperties {
  const t = glass[tier];
  return {
    background: t.bg,
    backdropFilter: t.blur,
    WebkitBackdropFilter: t.blur,
    border: t.border,
    boxShadow: `${t.shadow}, ${t.innerHighlight}`,
  };
}

/**
 * Compose a workspace glass surface tinted to a per-workspace accent.
 *
 * @param accentHex the workspace accent (e.g. `#9B59B6`); null/invalid falls back to neutral.
 * @param tier glass material tier; defaults to `surface`.
 */
export function accentGlass(
  accentHex: string | null | undefined,
  tier: GlassTier = 'surface',
  options: AccentGlassOptions = {},
): CSSProperties {
  const base = neutralGlass(tier);
  const rgb = accentHex ? parseHex(accentHex) : null;
  if (!rgb) return base;

  const cfg = ACCENT_BY_TIER[tier];
  const borderAlpha = options.borderAlpha ?? cfg.border;
  const glowAlpha = options.glowAlpha ?? cfg.glow;
  const t = glass[tier];

  const border = borderAlpha > 0 ? `1px solid ${rgba(rgb, borderAlpha)}` : t.border;
  const glow = glowAlpha > 0 ? `${cfg.glowSpread} ${rgba(rgb, glowAlpha)}` : t.shadow;

  return {
    ...base,
    border,
    boxShadow: `${glow}, ${t.innerHighlight}`,
  };
}
