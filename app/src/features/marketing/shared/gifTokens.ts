/**
 * Per-domain accents. `development` mirrors the real Grants workspace purple
 * (and clears WCAG AA at 4.57:1 with white text). `programs` and `donor` are
 * deepened from their lighter counterparts so both the accent-filled active tab
 * (white text) and the accent-on-white demo text clear AA (4.5:1).
 */
export const GIF_ACCENTS = {
  development: '#9B59B6',
  programs: '#2f74ab',
  donor: '#a25f3a',
} as const;

/** A low-alpha tint of an accent, for soft fills (selected pills, chips). */
export function accentSoft(accent: string, alpha = 0.12): string {
  return `color-mix(in srgb, ${accent} ${Math.round(alpha * 100)}%, transparent)`;
}
