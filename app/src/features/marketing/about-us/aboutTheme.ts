/**
 * ABOUT PAGE: light theme tokens.
 *
 * The /about route renders on the vellum (cream) navbar theme, so the page
 * background matches the nav. These tokens keep every About section aligned
 * on one light palette derived from the shared design tokens.
 */
export const aboutTheme = {
  // Surfaces
  bg: '#F5F5F0', // vellum, matches the navbar on this route
  paper: '#FBFAF6', // raised cards (the letter)
  panel: '#FFFFFF',

  // Ink hierarchy (text on light)
  ink: '#1A1A1A',
  inkSoft: '#33322E',
  muted: '#6B6A63',
  faint: '#8C8B82',

  // Brand gold, tuned for contrast on cream
  gold: '#B8860B', // large display accents
  goldLabel: '#7A5E12', // small uppercase labels, AA on cream
  goldSoft: 'rgba(184, 134, 11, 0.10)',
  goldEdge: 'rgba(184, 134, 11, 0.28)',

  // Lines
  line: 'rgba(26, 26, 24, 0.10)',
  lineSoft: 'rgba(26, 26, 24, 0.06)',

  font: '"Manrope", sans-serif',
} as const;

export const aboutEase = [0.25, 0.46, 0.45, 0.94] as const;
