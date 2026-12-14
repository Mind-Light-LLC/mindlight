import type { CSSProperties } from 'react';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';

/**
 * Shared styles for the Creation Studio typed controls, so each control file
 * stays small and the composer reads consistently. The accent is always
 * supplied by the caller, never hardcoded here.
 *
 * COLOURS COME FROM THE THEME CONTRACT, NOT THE TOKEN SCALE. These read
 * `colors.textPrimary` and friends, which resolve through `palette.ts` to
 * frozen hexes (`#1a1a1a`, `#888888`) that cannot know which scene is showing.
 * On the evening ground that put every control label at roughly 1:1 against the
 * sheet behind it. See `src/styles/creationStudioTokens.ts` for the measurement
 * and the rule.
 */

export const controlLabelStyle: CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: 700,
  color: C.ink,
};

/**
 * A text input has to state its own ground. This style used to set a border and
 * a radius and nothing else, so the field fell through to the user agent's
 * `field` background and `fieldtext` ink: a white box with black text sitting in
 * a dark sheet, which is why the composer's inputs did not match the rest of the
 * creation surface.
 */
export const controlInputStyle: CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.85rem',
  borderRadius: '12px',
  border: `1px solid ${C.borderSubtle}`,
  background: 'transparent',
  color: C.ink,
  fontSize: '0.9rem',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

export const controlHintStyle: CSSProperties = {
  fontSize: '0.72rem',
  color: C.muted,
};

/** Base style for a chip button; the caller layers pressed/accent state on top. */
export const chipBaseStyle: CSSProperties = {
  minHeight: '44px',
  padding: '0.5rem 0.9rem',
  borderRadius: '999px',
  border: `1px solid ${C.borderSubtle}`,
  background: 'transparent',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: C.ink,
  cursor: 'pointer',
};

/** A label / control / hint stack. The composer's only field wrapper. */
export const controlFieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
};

/** A hint that runs to a second line, as most of the composer's do. */
export const controlHintBlockStyle: CSSProperties = {
  ...controlHintStyle,
  lineHeight: 1.45,
};

/** Validation text under a control. */
export const controlErrorStyle: CSSProperties = {
  fontSize: '0.75rem',
  fontWeight: 600,
  color: C.danger,
};

/** A chip in its selected state, tinted by the workspace accent. */
export function selectedChipStyle(accent: string): CSSProperties {
  return { ...chipBaseStyle, borderColor: accent, color: accent, fontWeight: 700 };
}
