/**
 * `#RRGGBB` → `rgba(r, g, b, alpha)`. Accent hexes come from the nav accent
 * catalog (`accentForTab`), so anything malformed falls back to brand gold
 * rather than throwing mid-render.
 */
const HEX_PATTERN = /^#([0-9a-f]{6})$/i;
const BRAND_GOLD = 'C69F4E';

export function hexToRgba(hex: string, alpha: number): string {
  const matched = HEX_PATTERN.exec(hex.trim())?.[1] ?? BRAND_GOLD;
  const r = parseInt(matched.slice(0, 2), 16);
  const g = parseInt(matched.slice(2, 4), 16);
  const b = parseInt(matched.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
