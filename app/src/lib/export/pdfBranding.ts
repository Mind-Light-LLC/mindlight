/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PDF BRANDING — per-nonprofit theme + logo resolution for exported documents
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Shared, side-effect-free helpers that turn a nonprofit's `theme_color` and
 * `logo_url` into values a jsPDF document can draw: an accent colour that is
 * always dark enough to read on white, a matching light tint for panel fills,
 * a readable text colour for coloured backgrounds, and an async logo loader.
 *
 * Every generator can opt in; if the org has no theme/logo we fall back to the
 * Mind Light GOLD accent so reports still look intentional.
 */

import { GOLD, DARK, WHITE, type RGB } from './pdfHelpers';

// ─── Colour maths ────────────────────────────────────────────────────────────

/** Parse `#rgb` / `#rrggbb` (with or without `#`) into an RGB triple. */
export function hexToRgb(hex: string | null | undefined): RGB | null {
  if (!hex || typeof hex !== 'string') return null;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function relativeLuminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Dark ink for light backgrounds, white for dark ones. */
export function readableTextColor(bg: RGB): RGB {
  return relativeLuminance(bg) > 0.55 ? DARK : WHITE;
}

/** Mix a colour toward white by `amount` (0 = unchanged, 1 = white). */
export function tintTowardWhite(rgb: RGB, amount: number): RGB {
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return [mix(rgb[0]), mix(rgb[1]), mix(rgb[2])] as const;
}

/** Mix a colour toward black by `amount` (0 = unchanged, 1 = black). */
export function darken(rgb: RGB, amount: number): RGB {
  const mix = (c: number) => Math.round(c * (1 - amount));
  return [mix(rgb[0]), mix(rgb[1]), mix(rgb[2])] as const;
}

// ─── Resolved brand ──────────────────────────────────────────────────────────

export interface ReportBrand {
  /** Accent for bars, rules and figures — guaranteed readable on white. */
  accent: RGB;
  /** Text colour to place ON the accent (labels inside filled headers). */
  onAccent: RGB;
  /** Very light accent wash for panel / metric-card fills. */
  tint: RGB;
  /** Mid-light accent for hairline table-header fills. */
  tintStrong: RGB;
  /** True when the org supplied its own theme colour (vs. the GOLD fallback). */
  isCustom: boolean;
}

interface ThemedNonprofit {
  theme_color?: string | null;
}

/**
 * Resolve a drawable brand from a nonprofit. A theme colour that is too light
 * to read on white paper is darkened so section rules and figures stay legible,
 * while the original hue still drives the light tints.
 */
export function resolveReportBrand(
  nonprofit: ThemedNonprofit | null | undefined,
  fallback: RGB = GOLD,
): ReportBrand {
  const raw = hexToRgb(nonprofit?.theme_color);
  const isCustom = !!raw;
  const base = raw || fallback;
  // Keep the accent dark enough (luminance target) for ink on white.
  const accent = relativeLuminance(base) > 0.62 ? darken(base, 0.35) : base;
  return {
    accent,
    onAccent: readableTextColor(accent),
    tint: tintTowardWhite(base, 0.9),
    tintStrong: tintTowardWhite(base, 0.82),
    isCustom,
  };
}

// ─── Logo loading ─────────────────────────────────────────────────────────────

export interface LogoImage {
  dataUrl: string;
  format: 'PNG' | 'JPEG' | 'WEBP';
  /** Natural pixel dimensions, used to preserve aspect ratio when placed. */
  width: number;
  height: number;
}

function formatFromMime(mime: string): LogoImage['format'] | null {
  if (mime.includes('png')) return 'PNG';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'JPEG';
  if (mime.includes('webp')) return 'WEBP';
  return null;
}

/**
 * Fetch an image URL and return it as a data URL plus natural dimensions,
 * ready for `doc.addImage`. Best-effort: any failure (CORS, 404, non-browser
 * runtime, unsupported format like SVG) resolves to `null` so report
 * generation never blocks on a missing logo.
 */
export async function loadImageAsDataUrl(
  url: string | null | undefined,
): Promise<LogoImage | null> {
  if (!url || typeof fetch === 'undefined' || typeof document === 'undefined') return null;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const format = formatFromMime(blob.type);
    if (!format) return null; // jsPDF can't embed SVG/other vector formats.

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

    const { width, height } = await new Promise<{ width: number; height: number }>(
      (resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => reject(new Error('logo decode failed'));
        img.src = dataUrl;
      },
    );
    if (!width || !height) return null;

    return { dataUrl, format, width, height };
  } catch {
    return null;
  }
}

/** Convenience: load a nonprofit's `logo_url` (returns null when absent). */
export function loadNonprofitLogo(
  nonprofit: { logo_url?: string | null } | null | undefined,
): Promise<LogoImage | null> {
  return loadImageAsDataUrl(nonprofit?.logo_url);
}
