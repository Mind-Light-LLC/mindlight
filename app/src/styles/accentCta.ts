/**
 * Call-to-action colours derived from a workspace accent.
 *
 * WHY THIS IS NOT JUST THE ACCENT. A workspace CTA is meant to read as its own
 * tab: the Programs "Create program" button should be the emerald of the
 * Programs nav item, not the brand gold every empty state used to paint
 * regardless of where it was mounted. Taken literally, "fill it with the
 * accent" ships unreadable buttons, because most of the accent ramp is
 * mid-tone. White on the Programs emerald (`#059669`) measures 3.77:1, under
 * the 4.5:1 WCAG bar for text.
 *
 * So the fill keeps the EXACT accent wherever an ink colour exists that clears
 * the bar on it, and the ink picks whichever of white or {@link ink}[900] does.
 * Every workspace accent but Team resolves that way, so the CTAs across the
 * product read as the same set of hues the nav does rather than as darkened
 * approximations of them. Team (`#6366f1`) clears neither at full strength
 * (4.46:1 white, 4.26:1 dark), so its fill is darkened only as far as white
 * needs, exactly as the Today facts chips are.
 *
 * `whiteSafeFill` is that darkening on its own, and is what the Today chips
 * use: they carry a white glyph unconditionally, so for them the fill is the
 * only free variable. It moved here from `src/features/home/today/chipFill.ts`
 * when the empty-state CTA needed the same math, because the alternative was
 * either a deep import into the Home feature or a second copy of WCAG.
 *
 * Pure and deterministic. The luminance math is the WCAG 2.x relative-luminance
 * formula, the same one the contrast checker uses.
 */
import { ink, surface } from './palette';

/** WCAG 2.x relative luminance for an 8-bit RGB triple. */
function relativeLuminance(rgb: readonly [number, number, number]): number {
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG contrast between two relative luminances, in either order. */
function contrastOf(a: number, b: number): number {
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** Contrast of pure white against the given color. */
export function contrastWithWhite(rgb: readonly [number, number, number]): number {
  return contrastOf(1, relativeLuminance(rgb));
}

function parseHex(hex: string): [number, number, number] | null {
  const raw = hex.trim().replace(/^#/, '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function toHex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

/** White needs this much contrast against the fill. The text bar, for margin. */
const TARGET_CONTRAST = 4.5;

/** Never darken past this, so a fill stays recognizably its tab's color. */
const MIN_SCALE = 0.3;

/** The two inks a solid CTA may carry, both canonical palette steps. */
const CTA_INK_LIGHT = surface.raised;
const CTA_INK_DARK = ink[900];

const DARK_INK_LUMINANCE = relativeLuminance(parseHex(CTA_INK_DARK) ?? [0, 0, 0]);

/**
 * Darken `accent` just enough that a white glyph on it clears
 * {@link TARGET_CONTRAST}. Returns the accent unchanged when it already does,
 * and returns the input untouched when it is not a hex color we can read.
 */
export function whiteSafeFill(accent: string): string {
  const rgb = parseHex(accent);
  if (!rgb) return accent;

  // Measure the ROUNDED value, not the float. Rounding to 8-bit channels can
  // lift luminance by a hair, so checking the float and returning the rounded
  // hex ships a color that measures just under target (4.49:1 for `#2c5`).
  const roundTo8Bit = (scale: number): [number, number, number] => [
    Math.round(rgb[0] * scale),
    Math.round(rgb[1] * scale),
    Math.round(rgb[2] * scale),
  ];

  let scale = 1;
  while (contrastWithWhite(roundTo8Bit(scale)) < TARGET_CONTRAST && scale > MIN_SCALE) {
    scale -= 0.01;
  }
  return scale === 1 ? accent : toHex(roundTo8Bit(scale));
}

export interface AccentCta {
  /** Solid background for the primary action. */
  fill: string;
  /** Label colour that clears {@link TARGET_CONTRAST} on `fill`. */
  ink: string;
  /** Hairline for the secondary action beside it, so the pair reads as a set. */
  borderSoft: string;
}

/**
 * Resolve a workspace accent into a readable solid CTA.
 *
 * Returns null for anything that is not a hex colour, so a caller passing a CSS
 * variable or an empty string falls back to its own default rather than
 * emitting an invalid value.
 */
export function accentCta(accent: string | null | undefined): AccentCta | null {
  const rgb = accent ? parseHex(accent) : null;
  if (!rgb) return null;

  const luminance = relativeLuminance(rgb);
  const borderSoft = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.35)`;

  if (contrastOf(1, luminance) >= TARGET_CONTRAST) {
    return { fill: accent as string, ink: CTA_INK_LIGHT, borderSoft };
  }
  if (contrastOf(DARK_INK_LUMINANCE, luminance) >= TARGET_CONTRAST) {
    return { fill: accent as string, ink: CTA_INK_DARK, borderSoft };
  }
  return { fill: whiteSafeFill(accent as string), ink: CTA_INK_LIGHT, borderSoft };
}
