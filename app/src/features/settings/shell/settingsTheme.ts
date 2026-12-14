import type { CSSProperties } from 'react';

/**
 * Light white-ground surface tokens for the Settings shell.
 *
 * `SETTINGS_SURFACE_VARS` overrides `--ml-*` surface, text, border, and overlay
 * variables locally on `SettingsDialog` and `SettingsLayout` so Settings
 * renders on crisp white (`#ffffff`) with neutral grays instead of warm tan.
 */
export const SETTINGS_SURFACE_VARS = {
  colorScheme: 'light',
  '--ml-elev-0': '#ffffff',
  '--ml-elev-1': '#ffffff',
  '--ml-elev-2': '#ffffff',
  '--ml-elev-3': '#ffffff',
  '--ml-color-bg-app': '#ffffff',
  '--ml-color-bg-surface': '#f4f4f5',
  '--ml-color-bg-elevated': '#ffffff',
  '--ml-color-surface-card': '#ffffff',
  '--ml-color-surface-elevated': '#ffffff',
  '--ml-color-surface-muted': '#f8f9fa',
  '--ml-color-bg-muted': 'rgba(15, 23, 42, 0.05)',
  '--ml-color-border-subtle': 'rgba(15, 23, 42, 0.09)',
  '--ml-color-border-strong': 'rgba(15, 23, 42, 0.16)',
  '--ml-color-text-primary': '#09090b',
  '--ml-color-text-muted': '#52525b',
  '--ml-color-accent-gold-soft': 'rgba(15, 23, 42, 0.06)',
  /* No brown on white: the accent, every "gold" button and the focus ring
     resolve to the same near-black ink the text uses (2026-11-16). */
  '--ml-color-accent-gold': '#18181b',
  '--ml-glass-button-gold-bg': '#18181b',
  '--ml-glass-button-gold-bg-hover': '#27272a',
  '--ml-glass-button-gold-bg-solid': '#18181b',
  '--ml-glass-button-gold-border': '#18181b',
  '--ml-glass-button-gold-ink': '#fafafa',
  '--ml-glass-button-gold-specular': 'inset 0 0 0 0 transparent',
  '--ml-glass-button-gold-shadow': '0 1px 2px rgba(9, 9, 11, 0.12)',
  '--ml-glass-button-gold-shadow-hover': '0 2px 6px rgba(9, 9, 11, 0.16)',
  '--ml-glass-button-focus-ring': 'rgba(9, 9, 11, 0.35)',
  '--ml-glass-overlay-bg': 'rgba(255, 255, 255, 0.96)',
  '--ml-glass-overlay-bg-solid': '#ffffff',
  '--ml-glass-overlay-border': 'rgba(15, 23, 42, 0.1)',
  '--ml-shadow-soft': '0 1px 3px rgba(15, 23, 42, 0.06)',
} as CSSProperties;

export const SETTINGS_THEME = {
  font: '"Manrope", sans-serif',
  /** Page canvas (white background for Settings dialog and panels). */
  canvas: 'var(--ml-color-bg-app, #ffffff)',
  /** Quiet neutral step off the white canvas for rail hover and muted fills. */
  surface: 'var(--ml-color-bg-surface, #f4f4f5)',
  /** Raised content cards on white. */
  card: 'var(--ml-color-surface-card, #ffffff)',
  borderSubtle: 'var(--ml-color-border-subtle, rgba(15, 23, 42, 0.09))',
  borderStrong: 'var(--ml-color-border-strong, rgba(15, 23, 42, 0.16))',
  ink: 'var(--ml-color-text-primary, #09090b)',
  muted: 'var(--ml-color-text-muted, #52525b)',
  /** Wayfinding accent (text/indicators). Near-black ink on white since 2026-11-16. */
  gold: 'var(--ml-color-accent-gold, #18181b)',
  goldSoft: 'var(--ml-color-accent-gold-soft, rgba(15, 23, 42, 0.06))',
  /** Ink for text or an icon sitting ON a solid accent fill. */
  goldInk: 'var(--ml-glass-button-gold-ink, #fafafa)',
  shadowSoft: 'var(--ml-shadow-soft, 0 1px 3px rgba(15, 23, 42, 0.06))',

  /** Input / control fill: a clean light neutral step inside white containers. */
  field: 'var(--ml-color-surface-muted, #f8f9fa)',
  /** Field fill while focused: clean white, so the ring carries the state. */
  fieldFocus: 'var(--ml-color-bg-elevated, #ffffff)',
  /** Focus ring. The single accessibility affordance every control shares. */
  ring: 'var(--ml-glass-button-focus-ring, rgba(9, 9, 11, 0.35))',
  /** Hairline BETWEEN rows in a group. Lighter than a container border. */
  divider: 'var(--ml-color-border-subtle, rgba(15, 23, 42, 0.09))',
  /** Hover wash for a row or rail item. */
  hover: 'var(--ml-color-bg-muted, rgba(15, 23, 42, 0.05))',
  /**
   * The ground a LOGO MARK sits on. The one surface in Settings that is light
   * in BOTH scenes, because an org's logo is a dark mark on transparency that
   * we do not own and must not recolour. Declared in the theme contract so the
   * exception is findable rather than inferred from a literal.
   */
  logoPlate: 'var(--ml-color-logo-plate, rgba(255, 255, 255, 0.9))',

  /* Status hues are SEMANTIC (did it work), never accents (where am I). The
     scene arms declare all three in both directions. */
  success: 'var(--ml-color-success, #3a7d44)',
  warning: 'var(--ml-color-warning, #b7791f)',
  danger: 'var(--ml-color-danger, #c0392b)',

  /** Corner radii. Three steps, so nothing is chosen ad hoc. */
  radiusField: 10,
  radiusGroup: 14,
  radiusPill: 999,
} as const;

/**
 * The type ramp, as the design manifest names it (`shared.typeRamp`). Settings
 * has no `display` size: the workspace name is the one display element on
 * screen and it belongs to the dashboard frame, not to a panel. A panel starts
 * at `heading`.
 */
export const SETTINGS_TYPE = {
  /** Panel title. One per screen. */
  heading: { fontSize: '1.05rem', fontWeight: 600, letterSpacing: '-0.01em' },
  /** Group title inside a panel. */
  group: { fontSize: '0.9rem', fontWeight: 600, letterSpacing: '-0.005em' },
  /** Row label. */
  label: { fontSize: '0.85rem', fontWeight: 550 },
  /** Content and field values. */
  body: { fontSize: '0.85rem', fontWeight: 400 },
  /** Descriptions, units, helper text. */
  caption: { fontSize: '0.78rem', fontWeight: 400, lineHeight: 1.55 },
} as const;
