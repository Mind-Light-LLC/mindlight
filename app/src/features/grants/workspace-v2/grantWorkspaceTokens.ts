/**
 * Glass token bindings for the v2 grant workspace (Slice 2: purple glass).
 *
 * Every surface in `workspace-v2/` and the promoted `GrantWorkspaceShell` builds
 * from THESE tokens. The base stays warm paper (the dashboard theme variables
 * under `[data-dashboard-warm-paper='true']`, src/styles/theme-contract.css);
 * the accent is now the Grants workspace purple `#9B59B6`, applied as a tint over
 * the neutral glass kit via `accentGlass`, never as an accent-colored background.
 *
 * The accent tokens (`gold`, `goldSoft`, `ICON_BRONZE`) are RETAINED BY NAME so
 * the dozens of existing consumers re-skin in one place, but their VALUES now
 * resolve to the purple accent. Do NOT hardcode hex in components; the only
 * literal colors that live in code are the documented accent and semantic
 * constants below (`GRANTS_ACCENT` and the urgent/overdue semantic).
 */
import type { CSSProperties } from 'react';

import { accentGlass as accentGlassBase } from '@styles/accentGlass';
import type { GlassTier } from '@styles/tokens.glass';
import { typography } from '@styles/tokens';

/** The Grants workspace accent (purple). The single accent source for this tree. */
export const GRANTS_ACCENT = '#9B59B6';

/**
 * Semantic exception: urgent / overdue. A deadline that has passed or a word
 * count over the limit reads in this red regardless of the workspace accent, the
 * same way green stays the financial / success semantic elsewhere. Kept as a
 * named token so no raw `#c0392b` / `#b3261e` hex survives in the components.
 */
export const URGENT = '#c0392b';
export const URGENT_SOFT = 'rgba(192, 57, 43, 0.10)';
export const URGENT_BORDER = 'rgba(192, 57, 43, 0.20)';

/**
 * Section-status traffic-light semantic (not the workspace accent). A section's
 * progress dot reads in these fixed colors regardless of the purple accent, the
 * same way `done` green stays the success semantic. Kept as named tokens so no
 * raw status hex lives in the component.
 */
export const SECTION_STATUS_COLORS = {
  not_started: 'rgba(26, 26, 23, 0.20)',
  drafting: '#c78a2a',
  in_review: '#4a7fc1',
  done: '#3a7d44',
} as const;

/**
 * Whole-row fill keyed to the same status semantic as `SECTION_STATUS_COLORS`.
 * The outline rail tints the entire section row rather than only the dot, so
 * progress is legible while scanning the list instead of requiring the reader
 * to resolve an 8px dot against a status word.
 *
 * `not_started` is deliberately `null`, not a grey tint: an untouched section
 * should recede, and tinting every row removes the contrast that makes the
 * finished ones stand out. Derived from the dot colors at 0.10 alpha so the two
 * can never drift apart.
 */
export const SECTION_STATUS_SOFT: Record<keyof typeof SECTION_STATUS_COLORS, string | null> = {
  not_started: null,
  drafting: 'rgba(199, 138, 42, 0.10)',
  in_review: 'rgba(74, 127, 193, 0.10)',
  done: 'rgba(58, 125, 68, 0.10)',
};

/**
 * Text on an accent-filled control: a purple-filled button reads in white in
 * both scenes. Kept as a named token so no raw `#ffffff` survives in components.
 */
export const ON_ACCENT = '#ffffff';

/** Soft shadow under an accent-filled control: the workspace accent at low alpha. */
export const ACCENT_SHADOW = '0 1px 6px rgba(155, 89, 182, 0.32)';

/**
 * Success semantic soft fill and border, derived from the same green as
 * `SECTION_STATUS_COLORS.done` (#3a7d44 = rgb(58, 125, 68)). Pairs with
 * `URGENT_SOFT` / `URGENT_BORDER` for pass/fail pills.
 */
export const SUCCESS_SOFT = 'rgba(58, 125, 68, 0.10)';
export const SUCCESS_BORDER = 'rgba(58, 125, 68, 0.22)';

/** Icon color at rest: ink. */
export const ICON_INK = 'var(--ml-color-text-primary, #1a1a17)';

/** Icon color when active or selected: the workspace accent (purple). */
export const ICON_BRONZE = GRANTS_ACCENT;

/**
 * The recolor map: every grants-view icon role maps to ink at rest and the
 * purple accent when active. No old gold, blue, or green hex survives.
 */
export const ICON_RECOLOR = {
  rest: ICON_INK,
  active: ICON_BRONZE,
} as const;

/**
 * Token bindings (CSS variable references with literal fallbacks). The accent
 * tokens (`gold`, `goldSoft`) now carry the purple accent; the neutral text,
 * border, and surface tokens keep the warm-paper palette.
 */
export const GRANT_WORKSPACE_TOKENS = {
  font: typography.family,
  /** Editorial serif (Fraunces) for display and section headings. */
  serif: typography.serif,
  /** Page canvas (paper in the morning, deep gold-black in the evening). */
  bgApp: 'var(--ml-color-bg-app, #fcfcfa)',
  /** A quiet warm step off the canvas (surface). */
  bgSurface: 'var(--ml-color-bg-surface, #f6f5f1)',
  /**
   * Raised content cards. Reads the scene-native card fill so cards flip with
   * the surface (dark glass at night) instead of staying hardcoded white;
   * falls back to white where the scene layer is not present.
   */
  card: 'var(--ml-color-surface-card, #ffffff)',
  borderSubtle: 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  borderStrong: 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.14))',
  /** Primary text (ink). */
  ink: 'var(--ml-color-text-primary, #1a1a17)',
  /** Muted text. */
  muted: 'var(--ml-color-text-muted, #6b6a64)',
  /**
   * Wayfinding accent (text and indicators). Follows the scene gold so Grants
   * reads in the same palette as the Home "Today" view; falls back to the
   * workspace purple where the scene layer is absent.
   */
  gold: 'var(--ml-color-accent-gold, #9b59b6)',
  /** Soft accent fill (selected pills, chips): the scene gold at low alpha. */
  goldSoft: 'var(--ml-color-accent-gold-soft, rgba(155, 89, 182, 0.12))',
  shadowSoft: 'var(--ml-shadow-soft, 0 1px 2px rgba(26, 26, 23, 0.05))',
} as const;

/**
 * The grants type scale.
 *
 * WHY THIS EXISTS. The workspace read heavy and cramped next to the tools people
 * compare it to, and the cause was two things compounding. Sizes clustered
 * between 0.85rem and 1.1rem, so nothing was clearly more important than
 * anything else and every surface leaned on WEIGHT to create hierarchy instead.
 * Weight then ran to 800 and 900 in ordinary chrome. Manrope is a wide, geometric
 * face; at 800 and small sizes it turns into a slab, which is exactly the
 * "stocky" quality.
 *
 * The fix is hierarchy by SIZE and SPACE, with weight held in reserve. Display
 * sizes get negative tracking because Manrope sets loose at scale, and only
 * uppercase micro-labels get positive tracking, which is the one case where
 * letter-spacing genuinely aids legibility rather than decorating.
 *
 * 600 is the ceiling for anything that is not a page title. If a thing needs to
 * stand out and 600 is not enough, it wants a size step or air around it, not
 * another 100 weight units.
 */
export const GRANT_TYPE = {
  /** Page and modal titles. Pair with `serif`. */
  display: { fontSize: '1.6rem', lineHeight: 1.2, letterSpacing: '-0.018em', fontWeight: 600 },
  /** Section heads inside a panel. */
  title: { fontSize: '1.15rem', lineHeight: 1.3, letterSpacing: '-0.014em', fontWeight: 600 },
  /** Card names, list row headings. */
  heading: { fontSize: '0.95rem', lineHeight: 1.35, letterSpacing: '-0.01em', fontWeight: 600 },
  /** Long-form reading and writing. Deliberately the largest body size. */
  prose: { fontSize: '1.0625rem', lineHeight: 1.75, letterSpacing: '-0.003em', fontWeight: 400 },
  /** Default UI text. */
  body: { fontSize: '0.9rem', lineHeight: 1.55, letterSpacing: '-0.005em', fontWeight: 400 },
  /** Secondary text, metadata, hints. */
  meta: { fontSize: '0.8rem', lineHeight: 1.5, letterSpacing: 0, fontWeight: 400 },
  /** Counts and numerals that must not reflow as they change. */
  numeric: { fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.005em' },
  /** Uppercase eyebrow labels. The one place positive tracking earns its keep. */
  eyebrow: {
    fontSize: '0.66rem',
    lineHeight: 1.4,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    fontWeight: 700,
  },
} as const;

/**
 * A grants glass surface, tinted to the purple accent over the neutral glass kit.
 * Use for cards, rails, and panels. Defaults to the `surface` tier (quietest).
 */
export function grantsGlass(
  tier: GlassTier = 'surface',
  options?: Parameters<typeof accentGlassBase>[2],
): CSSProperties {
  return accentGlassBase(GRANTS_ACCENT, tier, options);
}

/**
 * The data attributes the workspace root sets. `data-dashboard-warm-paper`
 * resolves the warm-paper tokens even with no ancestor; `data-scene-native`
 * opts the whole subtree into the scene palette (dark evening / warm morning),
 * so Grants reads the same Today colors as Home. Spread onto the root element.
 */
export const WARM_PAPER_ROOT_PROPS = {
  'data-dashboard-warm-paper': 'true',
  'data-scene-native': 'true',
} as const;
