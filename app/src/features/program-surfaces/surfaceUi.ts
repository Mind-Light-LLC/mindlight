import type { CSSProperties } from 'react';
import { colors, radius, typography } from '@styles/tokens';

/**
 * The one style vocabulary for program-surface controls.
 *
 * Every surface in this feature was painted in GOLD and hard WHITE while the
 * Programs workspace accent is emerald, which is two separate defects wearing
 * one coat of paint:
 *
 * 1. **Wrong accent.** `docs/product/design-stencils/00-foundation.md` allows one
 *    accent per workspace and names gold as chrome and brand only, never a
 *    workspace accent. A gold "Add tool" pill and gold active chips inside an
 *    emerald workspace read as a different product bolted on.
 * 2. **Frozen hexes.** `colors.white` is `#ffffff` and `colors.gold` is
 *    `#d4af37`; neither flips with the scene. On the evening ground that put a
 *    bright white textarea and white panels on near-black glass. The same defect
 *    was fixed twice already in this workspace, on the program cards and on the
 *    pulse strip, and it landed here because this feature lives one directory
 *    over and was never visited.
 *
 * So grounds come from `--ml-color-*` (which the scene redefines) and the accent
 * is `colors.successDark`, the Programs hue. Nothing here picks a hue of its own.
 */

/** Programs accent. The only accent this feature is allowed to use. */
export const SURFACE_ACCENT = colors.successDark;

/** Scene-aware ink and hairlines. These flip; the token hexes do not. */
export const INK = 'var(--ml-color-text-primary, #111827)';
export const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';
export const LINE = 'var(--ml-color-border-subtle, rgba(0,0,0,0.10))';
/** The ground under an input or an inset panel. */
export const FIELD_BG = 'var(--ml-color-bg-surface, #ffffff)';

export const surfaceInput: CSSProperties = {
  width: '100%',
  padding: '0.5rem 0.6rem',
  borderRadius: radius.md,
  border: `1px solid ${LINE}`,
  background: FIELD_BG,
  color: INK,
  fontSize: typography.base,
  fontFamily: typography.family,
  outline: 'none',
  boxSizing: 'border-box',
};

export const surfaceTextarea: CSSProperties = {
  ...surfaceInput,
  minHeight: 76,
  resize: 'vertical',
};

export const surfacePrimaryButton: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.5rem 0.9rem',
  borderRadius: radius.pill,
  border: `1px solid ${colors.successTint25}`,
  background: colors.successTint12,
  color: SURFACE_ACCENT,
  fontSize: typography.base,
  fontWeight: typography.bold,
  fontFamily: typography.family,
  cursor: 'pointer',
};

export const surfaceGhostButton: CSSProperties = {
  padding: '0.5rem 0.9rem',
  borderRadius: radius.pill,
  border: `1px solid ${LINE}`,
  background: 'transparent',
  color: INK,
  fontSize: typography.base,
  fontWeight: typography.semibold,
  fontFamily: typography.family,
  cursor: 'pointer',
};

export const surfaceIconButton: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  border: 'none',
  background: 'transparent',
  color: INK_MUTED,
  cursor: 'pointer',
  padding: '0.2rem',
};

/** A selectable chip. `active` tints with the accent, never with gold. */
export function surfaceChip(active: boolean): CSSProperties {
  return {
    padding: '0.35rem 0.7rem',
    borderRadius: radius.pill,
    border: `1px solid ${active ? colors.successTint25 : LINE}`,
    background: active ? colors.successTint12 : 'transparent',
    color: active ? SURFACE_ACCENT : INK_MUTED,
    fontSize: typography.sm,
    fontFamily: typography.family,
    fontWeight: active ? typography.bold : typography.medium,
    cursor: 'pointer',
  };
}

/** An inset panel inside a glass card (the creator popover, the add form). */
export const surfacePanel: CSSProperties = {
  borderRadius: radius.lg,
  border: `1px solid ${LINE}`,
  background: 'var(--ml-color-bg-elevated, #ffffff)',
  padding: '0.85rem',
};
