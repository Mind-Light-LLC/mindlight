/**
 * Theme-contract bindings for the creation sheets (Programs, Campaigns,
 * Volunteer opportunities, and the Events composer as it converges).
 *
 * WHY THIS FILE EXISTS, and the exact defect it closes. `BlueprintSheet` painted
 * its title with `colors.textPrimary`. That token resolves through
 * `src/styles/palette.ts` to `ink[900]`, which is the frozen string `#1a1a1a`. A
 * TypeScript constant cannot know which scene is showing, and the sheet renders
 * on the overlay glass tier, which on the evening ground is `rgba(28, 24, 16,
 * 0.94)`. Measured on the real component before this change: the "New program"
 * heading came out at **1.02:1** against the surface behind it. Not dim. Gone.
 *
 * That is the same failure `eventWorkspaceTokens.ts` was written for, one tier
 * up: the Events workspace fixed its own tab and the shared creation sheet every
 * other workspace opens was left on the literals.
 *
 * The fix is the one Grants, Programs and Events already use.
 * `CREATION_ROOT_PROPS` goes on the sheet's own root, and the whole subtree
 * re-themes by cascade; components read the names below instead of importing
 * `colors`.
 */
import type { CSSProperties } from 'react';

/**
 * Token bindings: CSS variable references with literal fallbacks, so a sheet
 * rendered outside the scene layer (a portal, a test harness) still gets a sane
 * value instead of an empty string.
 */
export const CREATION_TOKENS = {
  /** Sheet titles and any primary reading text. */
  ink: 'var(--ml-color-text-primary, #1a1a17)',
  /** Section labels, the PREVIEW eyebrow, footer notes, hints. */
  muted: 'var(--ml-color-text-muted, #6b6a64)',
  /**
   * Placeholder ink and empty-state glyphs. The contract has no third text
   * step, so this is muted at reduced alpha via `color-mix`, which keeps it
   * tied to the scene rather than reintroducing a literal grey.
   */
  faint: 'color-mix(in srgb, var(--ml-color-text-muted, #6b6a64) 55%, transparent)',
  borderSubtle: 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  /**
   * The unfilled half of the progress rail. This was `colors.overlay10`, a
   * black at 10%, which is a fine track on paper and invisible on the evening
   * ground: the rail looked like a floating green stub with no track behind it.
   */
  track: 'color-mix(in srgb, var(--ml-color-text-primary, #1a1a17) 12%, transparent)',
  danger: 'var(--ml-color-danger, #dc2626)',
  /** Danger at fill weight, for the tinted plate behind an error message. */
  dangerSoft: 'color-mix(in srgb, var(--ml-color-danger, #dc2626) 12%, transparent)',
} as const;

/**
 * THE RULE THIS FILE ENFORCES, stated once.
 *
 * A creation sheet may not name a colour. Not a hex, not an rgba, not a frozen
 * `colors.*` token. It reads a name from here, and this file is the only place
 * that knows what the scene is.
 *
 * The one legitimate exception is the workspace `accent`, which arrives as a
 * prop because it belongs to the workspace the sheet was opened from, not to
 * the sheet. A campaign opened inside a program reads as that program end to
 * end, and that is a per-caller fact this file cannot know.
 */

/**
 * Goes on the creation sheet's own root. The sheet portals to `document.body`,
 * OUTSIDE whatever workspace root set the scene, so it does not inherit one:
 * without this the tokens above fall back to their light-arm literals on a dark
 * ground, which is the bug restated rather than fixed.
 */
export const CREATION_ROOT_PROPS = {
  'data-dashboard-warm-paper': 'true',
  'data-scene-native': 'true',
} as const;

/** Text on an accent-filled control reads white in both scenes. */
export const ON_CREATION_ACCENT: CSSProperties['color'] = '#ffffff';
