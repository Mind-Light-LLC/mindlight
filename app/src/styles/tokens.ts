/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT DESIGN TOKENS — Single Source of Truth
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Every repeated visual constant in the codebase lives here.
 * Derived from auditing 372 files and 5,000+ inline style values.
 *
 * Import in any component:
 *   import { colors, typography, radius, shadows, borders } from '../../styles/tokens';
 *
 * Usage with existing inline styles (drop-in replacement):
 *   style={{ color: colors.textSecondary, fontSize: typography.sm, borderRadius: radius.lg }}
 *
 * Legacy re-exports at the bottom (COLORS, TYPOGRAPHY, EFFECTS) for backward compat.
 */

// ── Glass material tiers + motion scale (workspace glass kit) ──────────
export { glass, motion } from './tokens.glass';

// ── Colors ──────────────────────────────────────────────────────────────
/**
 * LEGACY SURFACE. Every name below still resolves, so nothing breaks, but each
 * one now points at a canonical value in ./palette.ts rather than carrying its
 * own hex. Prefer the canonical ramps in new code:
 *
 *   colors.textTertiary  ->  ink[500]
 *   colors.offWhite      ->  surface.canvas
 *   colors.successAlt    ->  semantic.success
 *   colors.goldTint15    ->  tint(brand.gold, 0.15)
 *
 * Four legacy names shifted value in the consolidation, all of them duplicates
 * of a hue the product already had. They are listed in DEPRECATED_COLOR_ALIASES
 * with what changed and why.
 */
import { ink, surface, line, semantic, brand, workspaceAccent, tint } from './palette';

export { ink, surface, line, semantic, brand, workspaceAccent, tint };

const legacyColors = {
  // Brand
  gold: brand.gold,
  goldDark: brand.goldDeep,
  goldLight: brand.goldWash,
  goldBright: brand.gold,

  // Surfaces
  black: surface.darker,
  dark: surface.dark,
  darkerBg: surface.darker,
  night: surface.dark,
  white: surface.raised,
  vellum: surface.sunk,
  offWhite: surface.canvas,
  warmWhite: surface.canvas,
  paper: surface.paper,
  paperRaised: surface.raised,

  // Text hierarchy
  textPrimary: ink[900],
  textSecondary: ink[600],
  textTertiary: ink[500],
  textMuted: ink[400],
  textFaint: ink[400],
  textDisabled: ink[300],
  textPlaceholder: ink[300],
  textDark: ink[800],
  textDarker: ink[800],
  textLight: ink[700],
  textInverse: surface.raised,
  textOffWhite: brand.goldWash,

  // Semantic
  success: semantic.success,
  successAlt: semantic.success,
  successDark: semantic.successDeep,
  successBright: semantic.success,
  successClassic: semantic.success,
  warning: semantic.warning,
  warningDark: semantic.warningDeep,
  error: semantic.danger,
  errorAlt: semantic.danger,
  info: semantic.info,
  infoAlt: semantic.info,
  purple: workspaceAccent.grants,
  purpleDark: workspaceAccent.grants,
  /**
   * Legacy orange alias resolved to `semantic.warningDeep` (distinct from
   * `workspaceAccent.events`). New code should import `semantic.warningDeep`
   * or `workspaceAccent.events` directly.
   */
  orange: semantic.warningDeep,

  /** Financial Management workspace + Phil "Financials" mode. Prefer workspaceAccent.financials. */
  financialManagementAccent: workspaceAccent.financials,

  // Success tints. Prefer tint(semantic.success, alpha).
  successTint08: tint(semantic.success, 0.08),
  successTint12: tint(semantic.success, 0.12),
  successTint15: tint(semantic.success, 0.15),
  successTint18: tint(semantic.success, 0.18),
  successTint25: tint(semantic.success, 0.25),

  // Gold tints. Prefer tint(brand.gold, alpha).
  goldTint5: tint(brand.gold, 0.05),
  goldTint8: tint(brand.gold, 0.08),
  goldTint10: tint(brand.gold, 0.1),
  goldTint15: tint(brand.gold, 0.15),
  goldTint20: tint(brand.gold, 0.2),
  goldTint30: tint(brand.gold, 0.3),

  // Neutral overlays. Prefer the `line` tokens for borders.
  overlay2: 'rgba(0,0,0,0.02)',
  overlay3: 'rgba(0,0,0,0.03)',
  overlay4: line.faint,
  overlay5: 'rgba(0,0,0,0.05)',
  overlay6: 'rgba(0,0,0,0.06)',
  overlay8: line.base,
  overlay10: 'rgba(0,0,0,0.1)',
  overlay30: 'rgba(0,0,0,0.3)',
  overlay50: 'rgba(0,0,0,0.5)',

  // Light overlays (on dark backgrounds).
  lightOverlay2: 'rgba(255,255,255,0.02)',
  lightOverlay3: 'rgba(255,255,255,0.03)',
  lightOverlay4: 'rgba(255,255,255,0.04)',
  lightOverlay5: 'rgba(255,255,255,0.05)',
  lightOverlay10: line.onDark,
  lightOverlay40: 'rgba(255,255,255,0.4)',
};

/**
 * Values widen to `string` on the way out. The canonical ramps in ./palette.ts
 * are `as const` so their KEYS autocomplete, but a literal type leaking through
 * this legacy surface makes any prop that defaults to a token accept only that
 * one hex, which is how `accent={FINANCIAL_TAB_ACCENT}` stopped compiling.
 * Keys stay exact, so a typo is still a type error.
 */
export const colors: { [K in keyof typeof legacyColors]: string } = legacyColors;

/**
 * The legacy names, what each now resolves to, and whether the pixel changed.
 * A test asserts this stays in step with `colors`, so the record cannot rot.
 *
 * Only four values moved, every one of them a duplicate of a hue the product
 * already had more of. Together they cover 20 call sites.
 */
export const DEPRECATED_COLOR_ALIASES: Record<string, { canonical: string; shifted?: string }> = {
  success: {
    canonical: 'semantic.success',
    shifted:
      '#10b981 -> #22c55e. Five greens collapse to the one the product already used most (125 raw usages) and which is also the Financials accent.',
  },
  successAlt: { canonical: 'semantic.success', shifted: '#27ae60 -> #22c55e. Same collapse.' },
  successClassic: { canonical: 'semantic.success', shifted: '#2ecc71 -> #22c55e. Never imported.' },
  errorAlt: { canonical: 'semantic.danger', shifted: '#e74c3c -> #ef4444. Two reds, one meaning.' },
  infoAlt: { canonical: 'semantic.info', shifted: '#3498db -> #3b82f6. Two blues, one meaning.' },
  goldBright: { canonical: 'brand.gold', shifted: '#ffd700 -> #d4af37. Never imported.' },
  darkerBg: { canonical: 'surface.darker', shifted: '#0a0808 -> #0a0a0a. Never imported.' },
  night: { canonical: 'surface.dark', shifted: '#111111 -> #1a1a1a. Never imported.' },
  warmWhite: { canonical: 'surface.canvas', shifted: '#f8f8f8 -> #fafafa. Never imported.' },
  purple: { canonical: 'workspaceAccent.grants', shifted: '#8b5cf6 -> #9b59b6. Never imported.' },
  purpleDark: { canonical: 'workspaceAccent.grants', shifted: '#7c3aed -> #9b59b6.' },
  orange: {
    canonical: 'semantic.warningDeep',
    shifted:
      '#e67e22 -> #d97706. Legacy orange retired into semantic.warningDeep; Events uses workspaceAccent.events.',
  },
  gold: { canonical: 'brand.gold' },
  goldDark: { canonical: 'brand.goldDeep' },
  goldLight: { canonical: 'brand.goldWash' },
  textOffWhite: { canonical: 'brand.goldWash' },
  black: { canonical: 'surface.darker' },
  dark: { canonical: 'surface.dark' },
  white: { canonical: 'surface.raised' },
  paperRaised: { canonical: 'surface.raised' },
  textInverse: { canonical: 'surface.raised' },
  vellum: { canonical: 'surface.sunk' },
  offWhite: { canonical: 'surface.canvas' },
  paper: { canonical: 'surface.paper' },
  textPrimary: { canonical: 'ink[900]' },
  textDark: { canonical: 'ink[800]' },
  textDarker: { canonical: 'ink[800]', shifted: '#444444 -> #333333. Never imported.' },
  textLight: { canonical: 'ink[700]' },
  textSecondary: { canonical: 'ink[600]' },
  textTertiary: { canonical: 'ink[500]' },
  textMuted: { canonical: 'ink[400]' },
  textFaint: {
    canonical: 'ink[400]',
    shifted:
      '#aaaaaa -> #999999. One usage in the whole product; the distinction was not visible and was not being made.',
  },
  textDisabled: { canonical: 'ink[300]', shifted: '#bbbbbb -> #cccccc. Never imported.' },
  textPlaceholder: { canonical: 'ink[300]' },
  successDark: { canonical: 'semantic.successDeep' },
  successBright: { canonical: 'semantic.success' },
  warning: { canonical: 'semantic.warning' },
  warningDark: { canonical: 'semantic.warningDeep' },
  error: { canonical: 'semantic.danger' },
  info: { canonical: 'semantic.info' },
  financialManagementAccent: { canonical: 'workspaceAccent.financials' },
};

// ── Typography ──────────────────────────────────────────────────────────
export const typography = {
  family: '"Manrope", sans-serif',
  familyMono: '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace',
  /** True serif stack for grant workspace headings. Wave 0 defaults to the Georgia fallback;
   *  Newsreader (Google Fonts) is loaded in Wave 1 via index.html for the full web-font experience. */
  familySerif: '"Newsreader", Georgia, serif',
  /** Editorial serif for workspace titles and section heads. Fraunces is already loaded in index.html;
   *  pair with `family` (Manrope) for body. Used by the PDF-first grant workspace (Paper + Ink direction). */
  serif: '"Fraunces", Georgia, "Times New Roman", serif',

  // Size scale
  xxs: '0.55rem',
  xs: '0.65rem',
  sm: '0.75rem',
  base: '0.85rem',
  md: '0.9rem',
  lg: '1rem',
  xl: '1.1rem',
  '2xl': '1.2rem',
  '3xl': '1.5rem',
  '4xl': '1.8rem',
  '5xl': '2rem',
  '6xl': '2.5rem',

  // Weight scale
  light: '300',
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',

  // Tracking
  tight: '-0.02em',
  wide: '0.05em',
  wider: '0.1em',
  widest: '0.2em',
  caps: '0.15em', // For uppercase labels

  // Leading
  snug: '1.3',
  relaxed: '1.5',
  loose: '1.6',
};

// ── Border Radius ───────────────────────────────────────────────────────
export const radius = {
  xs: '4px',
  sm: '6px',
  md: '8px',
  base: '10px',
  lg: '12px',
  xl: '14px',
  '2xl': '16px',
  '3xl': '20px',
  '4xl': '24px',
  '5xl': '32px',
  pill: '50px',
  full: '50%',
};

// ── Shadows ─────────────────────────────────────────────────────────────
export const shadows = {
  xs: '0 1px 3px rgba(0,0,0,0.02)',
  sm: '0 2px 8px rgba(0,0,0,0.04)',
  md: '0 4px 15px rgba(0,0,0,0.06)',
  lg: '0 8px 30px rgba(0,0,0,0.08)',
  xl: '0 12px 40px rgba(0,0,0,0.12)',
  '2xl': '0 20px 60px rgba(0,0,0,0.15)',
  '3xl': '0 30px 80px rgba(0,0,0,0.3)',
  gold: '0 4px 15px rgba(212, 175, 55, 0.3)',
  goldLg: '0 8px 30px rgba(212, 175, 55, 0.4)',
  /** Soft emerald lift for Financial Management glass panels (works on light dashboard backgrounds). */
  financialGlass: '0 8px 28px rgba(34, 197, 94, 0.09)',
};

// ── Borders ─────────────────────────────────────────────────────────────
export const borders = {
  subtle: '1px solid rgba(0,0,0,0.06)',
  light: '1px solid rgba(0,0,0,0.08)',
  medium: '1px solid rgba(0,0,0,0.1)',
  gold: '1px solid rgba(212, 175, 55, 0.3)',
  goldLight: '1px solid rgba(212, 175, 55, 0.15)',
  goldFocus: '1.5px solid rgba(212, 175, 55, 0.5)',
  white: '1px solid rgba(255,255,255,0.05)',
  whiteMed: '1px solid rgba(255,255,255,0.1)',
  error: '1px solid rgba(239, 68, 68, 0.2)',
  dashed: '2px dashed rgba(0,0,0,0.1)',
};

// ── Gradients ───────────────────────────────────────────────────────────
export const gradients = {
  goldButton: 'linear-gradient(135deg, #D4AF37, #B8860B)',
  darkCard: 'linear-gradient(135deg, #1a1a1a, #0d2137)',
  heroBlack: 'linear-gradient(180deg, #0a0a0a 0%, #111 100%)',
  cardSurface: 'linear-gradient(180deg, #fefefe 0%, #f8f7f4 100%)',
  navFade: 'linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%)',
};

// ── Transitions ─────────────────────────────────────────────────────────
export const transitions = {
  fast: 'all 0.15s ease',
  base: 'all 0.2s ease',
  medium: 'all 0.25s ease',
  slow: 'all 0.4s ease',
  spring: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
};

// ── Z-Index Scale ───────────────────────────────────────────────────────
// A layer that is not on this scale cannot be reasoned about from any other
// file, which is how the Files upload dialog came to paint behind the very
// window that opened it. Put new layers here, not inline.
export const zIndex = {
  base: 1,
  dropdown: 10,
  sticky: 100,
  overlay: 1000,
  modal: 10000,
  /** A workspace pop-out window (Files, Memory): the `Modal` primitive default. */
  workspaceWindow: 11000,
  /**
   * A dialog a workspace window itself raises (upload, preview, confirm). Must
   * outrank `workspaceWindow` AND be portalled to `document.body`: the workspace
   * content column is a stacking context (`<main>` is `position: relative;
   * z-index: 1`), and a number alone cannot escape one.
   */
  workspaceDialog: 12000,
  toast: 50000,
  navbar: 100000,
};

// ── Breakpoints ─────────────────────────────────────────────────────────
export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
};

// ── Category / Map Colors ───────────────────────────────────────────────
export const categoryColors = {
  // Synced precisely with MapFilterBar.jsx to ensure consistent cross-platform colors
  All: '#FFFFFF',
  'Community Services': '#FF8A80',
  'Human Services': '#FF8A80', // Fallback
  Education: '#82B1FF',
  'Community Engagement': '#B388FF',
  'Community Development': '#B388FF', // Fallback
  'Youth Mentorship': '#82B1FF',
  'Youth Development': '#82B1FF', // Fallback
  'Health & Wellness': '#FF80AB',
  Health: '#FF80AB', // Core alias (Pink)
  Environment: '#69F0AE',
  'Animal Welfare': '#FFAB40',
  'Arts & Culture': '#EA80FC',
  'Arts, Culture': '#EA80FC', // Fallback
  International: '#80D8FF',
  'Senior Services': '#AEC6CF',
  Religion: '#C0A080', // Legacy fallback
};

// ═══════════════════════════════════════════════════════════════════════════
// BACKWARD COMPATIBILITY — Legacy exports used by existing components
// Note: Migrate consumers to the new named exports above
// ═══════════════════════════════════════════════════════════════════════════

export const COLORS = {
  WHITE: colors.white,
  PURE_BLACK: '#000000',
  DARK_BG: colors.black,
  TEXT_OFF_WHITE: colors.textOffWhite,
  DEEP_SPACE: '#1a1a2e',
  GOLD: colors.gold,
  GOLD_BRIGHT: colors.goldBright,
  GOLD_MUTED: 'rgba(212, 175, 55, 0.6)',
  GOLD_GLOW: colors.goldTint20,
  OBSIDIAN: '#050505',
  ONYX: colors.black,
  NIGHT: '#0D0D12',
  CARD_BG: 'rgba(10, 10, 15, 0.6)',
  SUCCESS: '#00ff88',
  ERROR: '#ff4444',
  INFO: colors.infoAlt,
  WARN: colors.orange,
  TEXT_MAIN: colors.textOffWhite,
  TEXT_DIM: colors.textTertiary,
  TEXT_DARK: colors.textSecondary,
  TEXT_INVERSE: '#000000',
  BORDER_LIGHT: colors.goldTint20,
  BORDER_DIM: colors.lightOverlay10,
};

export const TYPOGRAPHY = {
  FAMILIES: {
    COURIER: typography.familyMono,
    INTER: '"Manrope", sans-serif',
    PLAYFAIR: typography.familySerif,
  },
  WEIGHTS: {
    LIGHT: typography.light,
    REGULAR: typography.normal,
    MEDIUM: typography.medium,
    SEMI_BOLD: typography.semibold,
    BOLD: typography.bold,
  },
  LETTER_SPACING: {
    TIGHT: '0.5px',
    NORMAL: '1px',
    WIDE: '2px',
    ULTRA: '4px',
  },
};

export const EFFECTS = {
  GLASS_FILTER: 'blur(20px)',
  GLOW_SHADOW: shadows.goldLg,
  TRANSITION_SMOOTH: transitions.slow,
};

export const THEME_COLOR_OPTIONS = [
  { key: 'gold', name: 'Gold', color: colors.gold },
  { key: 'sage', name: 'Sage Green', color: '#87AE73' },
  { key: 'ocean', name: 'Ocean Blue', color: colors.infoAlt },
  { key: 'coral', name: 'Sunset Coral', color: colors.orange },
  { key: 'lavender', name: 'Lavender', color: '#9D8AA5' },
];
