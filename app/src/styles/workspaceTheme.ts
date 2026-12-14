/**
 * ONE SHAPE FOR EVERY WORKSPACE THEME.
 *
 * Each item in `WORKSPACE_NAV_PILLS` is a workspace, and each workspace binds
 * the theme contract to its own accent. Before this file every one of them did
 * that by hand, and the copies had already drifted:
 *
 *   src/styles/eventWorkspaceTokens.ts          21 token names
 *   src/features/donors/donorWorkspaceTokens.ts 15 token names, no bgApp,
 *                                               no bgElevated, no scrim, no
 *                                               *Ink pairs, no shadowSoft
 *   src/features/financials/theme/…             3 names, glass only
 *   src/features/grants/workspace-v2/…          a fourth shape again
 *
 * Donors' own header says it copied Events. It copied Events as Events was
 * that week. So a component author moving between two tabs found the same
 * concept under a different name, or absent, and reached for a literal — which
 * is how a workspace ends up with a white card on the evening ground while the
 * tab next door is fine.
 *
 * `defineWorkspaceTheme` makes the token set structural rather than
 * conventional. Every workspace gets every name, spelled the same way, and the
 * ONLY thing a caller supplies is which accent it wears.
 * `workspaceTheme.test.ts` asserts the key sets are identical, so a name added
 * for one workspace is a name every workspace has.
 *
 * WHAT THIS FILE IS NOT. It is not a place to put a colour. Every value below
 * is a `var()` onto src/styles/theme-contract.css with a light-arm fallback, so
 * a surface rendered outside the scene layer (a portal, a test harness) gets a
 * sane value instead of an empty string. The fallback is the LIGHT arm on
 * purpose: everything outside the dashboard is light today.
 */
import type { CSSProperties } from 'react';

import { accentGlass as accentGlassBase, neutralGlass as neutralGlassBase } from './accentGlass';
import type { GlassTier } from './tokens.glass';

export interface WorkspaceThemeInput {
  /** The `WORKSPACE_NAV_PILLS` id this theme belongs to, e.g. `events`. */
  id: string;
  /**
   * The rail-chrome accent hex. Stays a literal because `accentGlass` and
   * `GlassCard` parse it to build a material tint, and a tint at low alpha
   * reads on either ground.
   *
   * This is NOT the text accent. See `accentVar` — the split is deliberate and
   * every workspace theme that has collapsed them has shipped an accent label
   * under the 4.5:1 floor in one scene or the other.
   */
  accentHex: string;
  /**
   * The CSS variable carrying the accent as TEXT and icon ink, contrast
   * corrected per scene by the theme contract (e.g. `--ml-accent-events`).
   */
  accentVar: string;
  /** Light-arm fallback for `accentVar`, used outside the scene layer. */
  accentFallback: string;
  /** The soft-fill variable and its light-arm fallback. */
  accentSoftVar: string;
  accentSoftFallback: string;
}

/**
 * The token names every workspace has. Adding one here adds it everywhere,
 * which is the point; there is no per-workspace extension hatch by design.
 */
export interface WorkspaceTokens {
  /** Primary text. Near-black on paper, near-white at night. */
  ink: string;
  /** Secondary text: labels, captions, units, context lines. */
  muted: string;
  /** Placeholder ink and empty-state glyphs. Muted at reduced alpha. */
  faint: string;
  /** A hairline-weight wash of ink, for inset wells and table stripes. */
  inkWash: string;

  /** Elevation tier 0: the page canvas. Nothing sits behind it. */
  bgApp: string;
  /** Elevation tier 1 as a solid: rails, wells, quiet steps off the canvas. */
  bgSurface: string;
  /** Elevation tier 2: nested panels, hover and active plates. */
  bgElevated: string;
  /**
   * Elevation tier 1 as a TINT: cards, list rows, stat tiles.
   *
   * Prefer this over `bgSurface` for anything card-shaped. It composites over
   * whatever is actually behind it, so a card nested inside a raised panel
   * lands a step above that panel instead of dropping back to tier 1.
   */
  card: string;
  /** Elevation tier 3: modals, dropdowns, toasts. The top of the stack. */
  overlay: string;

  borderSubtle: string;
  borderStrong: string;
  shadowSoft: string;
  /** Modal backdrop. Deeper and warmer in the evening than a flat black. */
  scrim: string;

  /** Wayfinding accent as TEXT and icons. Contrast-corrected per scene. */
  accent: string;
  /** Soft accent fill: selected pills, chips, icon plates. */
  accentSoft: string;

  /**
   * Status hues, per scene. A single frozen green cannot serve both grounds:
   * legible on warm paper is muddy on near-black. `*Ink` is the text and icon
   * weight; the bare name is the fill weight. Use ink on a surface and fill as
   * a background.
   */
  success: string;
  successInk: string;
  successSoft: string;
  warning: string;
  warningInk: string;
  danger: string;
  dangerInk: string;
  info: string;
  infoInk: string;

  /** The house gold, scene-aware: dimmed on paper, brightened at night. */
  gold: string;
  goldSoft: string;
  /**
   * Label ink ON a solid `gold` fill, which is NOT the same as `ink`.
   *
   * Text tokens track the GROUND; this tracks the ACCENT. Morning gold is a
   * bronze so its label is near-white, evening gold is a light gold so its
   * label is near-black. Painting `ON_ACCENT` white on the evening gold gives
   * roughly 1.5:1, which is how a gold button's label has disappeared here
   * before.
   */
  goldInk: string;
  /**
   * An inverted solid: the ink colour as a FILL, with the canvas as its label.
   *
   * This is the primary-button pattern that survives both scenes without a
   * second token. A literal `#1a1a1a` button with `#fff` text is a light-arm
   * pair: on the evening ground it becomes a near-black button on a near-black
   * card. Reading `onInkFill` for the label keeps the inversion honest.
   */
  inkFill: string;
  onInkFill: string;
}

export interface WorkspaceTheme {
  id: string;
  /** The rail-chrome accent hex, for material tints. */
  ACCENT: string;
  TOKENS: WorkspaceTokens;
  /** Data attributes for the workspace root element. Spread onto it. */
  ROOT_PROPS: Readonly<Record<string, string>>;
  /** Neutral glass for a tier. The default surface: no accent tint, no glow. */
  glass: (tier?: GlassTier) => CSSProperties;
  /**
   * Accent-tinted glass, for a surface that is genuinely SELECTED. The tint
   * carries state here. Do not use it for a card that is merely present.
   */
  accentGlass: (tier?: GlassTier, options?: Parameters<typeof accentGlassBase>[2]) => CSSProperties;
}

/** Text on an accent-filled control reads white in both scenes. */
export const ON_ACCENT = '#ffffff';

/**
 * Data attributes every workspace root sets.
 *
 * `data-dashboard-warm-paper` resolves the warm-paper tokens even with no
 * ancestor; `data-scene-native` opts the subtree into the scene palette, so the
 * whole tree re-themes by cascade rather than per-component.
 */
export const WORKSPACE_ROOT_PROPS = {
  'data-dashboard-warm-paper': 'true',
  'data-scene-native': 'true',
} as const;

/**
 * Build the token set for one workspace.
 *
 * THE RULE THIS ENFORCES, stated once: a component in a workspace may not name
 * a colour. Not a hex, not an rgba, not a frozen `colors.*` token. It reads a
 * name from its workspace theme, and the theme is the only thing that knows
 * what scene is showing.
 *
 * The failure that motivated it is worth keeping: card borders in Events were
 * `rgba(0, 0, 0, 0.06)`. That is a good hairline on warm paper and INVISIBLE on
 * the evening ground, so the calendar grid and every divider disappeared at
 * night. A border cannot be "black at low alpha"; it has to be a token that is
 * black-alpha in one scene and white-alpha in the other.
 */
export function defineWorkspaceTheme(input: WorkspaceThemeInput): WorkspaceTheme {
  const TOKENS: WorkspaceTokens = {
    ink: 'var(--ml-color-text-primary, #1a1a17)',
    muted: 'var(--ml-color-text-muted, #6b6a64)',
    faint: 'color-mix(in srgb, var(--ml-color-text-muted, #6b6a64) 55%, transparent)',
    inkWash: 'color-mix(in srgb, var(--ml-color-text-primary, #1a1a17) 4%, transparent)',

    bgApp: 'var(--ml-elev-0, #fafafa)',
    bgSurface: 'var(--ml-color-bg-surface, #f4f4f5)',
    bgElevated: 'var(--ml-elev-2, #fdfdfd)',
    card: 'var(--ml-color-surface-card, #ffffff)',
    overlay: 'var(--ml-elev-3, #ffffff)',

    borderSubtle: 'var(--ml-color-border-subtle, rgba(15, 23, 42, 0.08))',
    borderStrong: 'var(--ml-color-border-strong, rgba(15, 23, 42, 0.14))',
    shadowSoft: 'var(--ml-shadow-soft, 0 1px 2px rgba(15, 23, 42, 0.05))',
    scrim: 'var(--ml-color-scrim, rgba(15, 23, 42, 0.42))',

    accent: `var(${input.accentVar}, ${input.accentFallback})`,
    accentSoft: `var(${input.accentSoftVar}, ${input.accentSoftFallback})`,

    success: 'var(--ml-color-success, #3a7d44)',
    successInk: 'var(--ml-color-success-ink, #ffffff)',
    successSoft: 'color-mix(in srgb, var(--ml-color-success, #3a7d44) 12%, transparent)',
    warning: 'var(--ml-color-warning, #b7791f)',
    warningInk: 'var(--ml-color-warning-ink, #ffffff)',
    danger: 'var(--ml-color-danger, #c0392b)',
    dangerInk: 'var(--ml-color-danger-ink, #ffffff)',
    info: 'var(--ml-color-info, #2980b9)',
    infoInk: 'var(--ml-color-info-ink, #ffffff)',

    gold: 'var(--ml-color-accent-gold, #92702c)',
    goldSoft: 'var(--ml-color-accent-gold-soft, rgba(146, 112, 44, 0.12))',
    goldInk: 'var(--ml-color-accent-gold-ink, #fdfaf2)',
    inkFill: 'var(--ml-color-text-primary, #1a1a17)',
    onInkFill: 'var(--ml-elev-0, #fcfcfa)',
  };

  return {
    id: input.id,
    ACCENT: input.accentHex,
    TOKENS,
    ROOT_PROPS: WORKSPACE_ROOT_PROPS,
    glass: (tier: GlassTier = 'surface') => neutralGlassBase(tier),
    accentGlass: (tier: GlassTier = 'surface', options?: Parameters<typeof accentGlassBase>[2]) =>
      accentGlassBase(input.accentHex, tier, options),
  };
}

/** Every token name, for the parity test and the structure gate. */
export const WORKSPACE_TOKEN_NAMES = Object.freeze([
  'ink',
  'muted',
  'faint',
  'inkWash',
  'bgApp',
  'bgSurface',
  'bgElevated',
  'card',
  'overlay',
  'borderSubtle',
  'borderStrong',
  'shadowSoft',
  'scrim',
  'accent',
  'accentSoft',
  'success',
  'successInk',
  'successSoft',
  'warning',
  'warningInk',
  'danger',
  'dangerInk',
  'info',
  'infoInk',
  'gold',
  'goldSoft',
  'goldInk',
  'inkFill',
  'onInkFill',
] as const);
