/**
 * BRAND KIT: light theme tokens + motion language.
 *
 * The /brand-identity route renders on the vellum (cream) navbar theme, so the
 * page background copies the nav. This file holds the light palette, the dark
 * surfaces used by the theme-preview demo, and the shared motion constants that
 * power the page's animations.
 */

// ── Light surface + ink (the page itself) ───────────────────────────
export const light = {
  bg: '#F5F5F0', // vellum, copies the navbar background
  paper: '#FBFAF6',
  panel: '#FFFFFF',
  ink: '#1A1A1A',
  inkSoft: '#33322E',
  muted: '#6B6A63',
  faint: '#8C8B82',
  line: 'rgba(26, 26, 24, 0.10)',
  lineSoft: 'rgba(26, 26, 24, 0.06)',
} as const;

// ── Dark surfaces (shown inside the light/dark theme preview) ───────
export const dark = {
  bg: '#0A0808',
  panel: '#111111',
  lifted: '#1A1A1A',
  ink: '#FFFFFF',
  muted: 'rgba(255, 255, 255, 0.55)',
  faint: 'rgba(255, 255, 255, 0.35)',
  line: 'rgba(255, 255, 255, 0.08)',
} as const;

// ── Gold (the one brand accent) ─────────────────────────────────────
export const gold = {
  pure: '#D4AF37', // the canonical brand value shown in swatches
  display: '#B8860B', // large display text on cream
  label: '#7A5E12', // small uppercase labels, AA on cream
  bright: '#F2D06B',
  soft: 'rgba(184, 134, 11, 0.10)',
  edge: 'rgba(184, 134, 11, 0.28)',
  gradient: 'linear-gradient(135deg, #B8860B, #D4AF37)',
} as const;

// ── Motion language (the signature feel) ────────────────────────────
export const motionTokens = {
  /** Signature ease, used across reveals and the easing visualizer. */
  ease: [0.25, 0.46, 0.45, 0.94] as const,
  easeCss: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
  spring: { type: 'spring', stiffness: 220, damping: 18 } as const,
  springSoft: { type: 'spring', stiffness: 140, damping: 20 } as const,
  durations: { fast: 0.4, base: 0.6, slow: 0.9 },
} as const;

export const fonts = {
  sans: '"Manrope", sans-serif',
  mono: '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace',
} as const;
