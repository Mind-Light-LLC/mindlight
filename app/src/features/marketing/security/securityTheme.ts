/**
 * SECURITY PAGE: light theme tokens.
 *
 * The /security route renders on the vellum (cream) navbar theme, so the page
 * background copies the nav. Mirrors the marketing vellum palette used by the
 * About and Brand Kit pages (kept local to keep this page self-contained).
 */
export const sec = {
  bg: '#F5F5F0', // vellum, copies the navbar background
  paper: '#FBFAF6',
  panel: '#FFFFFF',
  ink: '#1A1A1A',
  inkSoft: '#33322E',
  muted: '#6B6A63',
  faint: '#8C8B82',
  line: 'rgba(26, 26, 24, 0.10)',
  lineSoft: 'rgba(26, 26, 24, 0.06)',

  gold: '#B8860B',
  goldLabel: '#7A5E12',
  goldSoft: 'rgba(184, 134, 11, 0.10)',
  goldEdge: 'rgba(184, 134, 11, 0.28)',
  goldGradient: 'linear-gradient(135deg, #B8860B, #D4AF37)',

  // Trust green for "verified / in place" affordances.
  green: '#1F9D57',
  greenSoft: 'rgba(31, 157, 87, 0.10)',
  greenEdge: 'rgba(31, 157, 87, 0.28)',

  font: '"Manrope", sans-serif',
  mono: '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace',
} as const;

export const secEase = [0.25, 0.46, 0.45, 0.94] as const;

/**
 * Mobile legibility floor. The security page uses a fine desktop type scale
 * (eyebrows and scope labels down to ~0.6rem). On phones that reads too small,
 * so raise anything under 0.8rem to a readable size while preserving the
 * relative hierarchy. Desktop is returned untouched. Pass isMobile from
 * useDevice(). Sizes >= 0.8rem are already comfortable and pass through.
 */
export const secFont = (rem: number, isMobile: boolean): string => {
  if (!isMobile || rem >= 0.8) return `${rem}rem`;
  if (rem <= 0.62) return '0.75rem'; // tiny scope labels: ~9.6-9.9px -> 12px
  if (rem <= 0.7) return '0.8rem'; //   section eyebrows: ~10.4-11px -> 12.8px
  return '0.86rem'; //                  small body notes: ~11.8-12.5px -> 13.8px
};
