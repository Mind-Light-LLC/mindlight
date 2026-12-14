/**
 * WCAG contrast helpers — pure functions, no dependencies.
 *
 * Used by the Appearance editor to keep an org's accent legible against the
 * background it chose, and to suggest a scrim for uploaded background images.
 */

/** Parse a #rgb or #rrggbb hex string into [r, g, b] 0-255. */
function parseHex(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const int = parseInt(h, 16);
  if (Number.isNaN(int) || h.length !== 6) return [0, 0, 0];
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

/** sRGB channel (0-255) → linear-light component. */
function channelToLinear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance (0 = black, 1 = white) of a hex color. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

/** WCAG contrast ratio between two hex colors (1 = none, 21 = max). */
export function contrastRatio(hexA: string, hexB: string): number {
  const lA = relativeLuminance(hexA);
  const lB = relativeLuminance(hexB);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return (lighter + 0.05) / (darker + 0.05);
}

/** WCAG AA rating for a contrast ratio against normal-size UI text. */
export function contrastRating(ratio: number): 'pass' | 'large-only' | 'fail' {
  if (ratio >= 4.5) return 'pass';
  if (ratio >= 3) return 'large-only';
  return 'fail';
}

/**
 * Average relative luminance of an already-loaded image, sampled on a small
 * canvas. Returns 0.5 (mid) if the image cannot be read (e.g. CORS-tainted).
 */
export function averageImageLuminance(img: HTMLImageElement): number {
  try {
    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0.5;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    let total = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      total +=
        0.2126 * channelToLinear(data[i]) +
        0.7152 * channelToLinear(data[i + 1]) +
        0.0722 * channelToLinear(data[i + 2]);
      count += 1;
    }
    return count > 0 ? total / count : 0.5;
  } catch {
    return 0.5;
  }
}

/**
 * Suggest a dark scrim opacity (0-0.75) for a background of the given
 * luminance, so light text stays legible. Brighter backgrounds need more scrim.
 */
export function suggestScrim(luminance: number): number {
  const clamped = Math.max(0, Math.min(1, luminance));
  // 0 lum -> 0.15 scrim; 1 lum -> 0.7 scrim.
  return Math.round((0.15 + clamped * 0.55) * 100) / 100;
}
