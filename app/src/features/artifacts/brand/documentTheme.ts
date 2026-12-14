/**
 * @module features/artifacts/brand/documentTheme
 *
 * An organisation's brand, resolved for a DOCUMENT rather than for a screen.
 *
 * The brand kit already exists and is well populated: `nonprofits.appearance`
 * carries `accentHex`, `backgroundPreset` and `fontPairing`, alongside
 * `logo_url` and the coarse `theme_color` enum. Every org on the platform has a
 * theme and two thirds have a logo. Until now nothing about a composed artifact
 * could see any of it, so a board report came out in platform defaults no
 * matter how much identity the org had already given us.
 *
 * WHY THIS IS NOT JUST `resolveOrgTheme`. That resolver is correct for what it
 * serves, the public Discovery Map profile, which is a screen. Five of its six
 * background presets are dark gradients (midnight, charcoal, forest, indigo,
 * harbor) and exactly one is light. A board report is a light-ground document:
 * it gets printed, exported to PDF, and read on paper by directors who are not
 * looking at the org's profile page. Inheriting `backgroundCss` would put a
 * quarterly packet on a midnight radial gradient, which is not the org
 * expressing its brand, it is the product failing to know what kind of object
 * it is making.
 *
 * So the document takes the parts of the brand that are portable across media,
 * the accent and the typefaces, and supplies its own ground. That is also how
 * real print identity systems work: a brand book gives you a colour and a face,
 * and the substrate is the substrate.
 *
 * THE ACCENT GETS A SECOND FORM. An accent chosen to sit on a dark profile can
 * be far too light to read as text on paper. Sage at #87AE73 is a perfectly good
 * rule or callout on white and a poor body colour on it. So the theme resolves
 * two values: `accent`, used verbatim for rules, section marks and figure
 * treatments where contrast does not gate legibility, and `accentInk`, the same
 * hue darkened until it clears the WCAG AA threshold against the paper. An org
 * that picked a pale accent keeps its colour and still has a readable document.
 *
 * Pure, and deliberately free of React and ProseMirror, so the contrast maths is
 * testable on its own.
 */

import {
  PLATFORM_ACCENT,
  accentHexForThemeColor,
  fontPairingById,
  parseAppearance,
  type OrgAppearance,
} from './orgTheme';

/**
 * The document ground. White rather than the workspace's morning cream
 * (#faf6ea), because this substrate ends up on paper and in PDF viewers that
 * paint their own page, and a cream that is right inside the app reads as a
 * scanning artifact once printed.
 */
export const DOCUMENT_GROUND = '#ffffff';

/** Body ink. The evening ground from the design manifest, which is a true near-black. */
export const DOCUMENT_INK = '#14110b';

/** WCAG AA for normal-size text. `accentInk` is darkened until it clears this. */
export const MIN_INK_CONTRAST = 4.5;

export interface DocumentBrandInput {
  orgName: string;
  logoUrl?: string | null;
  appearance?: OrgAppearance | null;
  /** The coarse accent enum (gold, sage, ocean, coral, lavender). */
  themeColor?: string | null;
}

export interface DocumentTheme {
  orgName: string;
  logoUrl: string | null;
  /** The org's accent verbatim: rules, section marks, figure treatments. */
  accent: string;
  /** The accent darkened until it reads as text on the paper ground. */
  accentInk: string;
  fontHeading: string;
  fontBody: string;
  ground: string;
  ink: string;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/** #rgb and #rrggbb -> [r, g, b], or null when the value is not a hex colour. */
export function parseHex(hex: string): [number, number, number] | null {
  const value = hex.trim().replace(/^#/, '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map((c) =>
      Math.round(clamp01(c / 255) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** WCAG relative luminance. */
export function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours; 1 when either is unparseable. */
export function contrastRatio(a: string, b: string): number {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) return 1;
  const la = relativeLuminance(ra);
  const lb = relativeLuminance(rb);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Darken a colour toward black until it clears `target` against `ground`.
 *
 * Scales the channels rather than converting through HSL: for darkening, a
 * uniform multiply holds the hue and the channel ratios steady, which is the
 * property that matters here. The org must still recognise its colour.
 *
 * Falls back to the document ink if the hue cannot reach the threshold, which in
 * practice only happens for a colour that is already black.
 */
export function darkenToContrast(hex: string, ground: string, target: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return DOCUMENT_INK;
  if (contrastRatio(hex, ground) >= target) return hex.trim().toLowerCase();

  for (let factor = 0.95; factor >= 0.05; factor -= 0.05) {
    const scaled = toHex([rgb[0] * factor, rgb[1] * factor, rgb[2] * factor]);
    if (contrastRatio(scaled, ground) >= target) return scaled;
  }
  return DOCUMENT_INK;
}

/**
 * Resolve a nonprofit's stored brand into the theme a document renders in.
 *
 * Accent precedence matches `resolveOrgTheme` exactly, deliberately: an explicit
 * `accentHex` wins, then the coarse `theme_color` enum, then the platform
 * default. An org that set its colour once should not see a different colour
 * depending on which surface is rendering it.
 */
export function resolveDocumentTheme(input: DocumentBrandInput): DocumentTheme {
  const appearance = parseAppearance(input.appearance);
  const accent =
    appearance.accentHex || accentHexForThemeColor(input.themeColor ?? null) || PLATFORM_ACCENT;
  const font = fontPairingById(appearance.fontPairing);
  const logoUrl = typeof input.logoUrl === 'string' && input.logoUrl.trim() ? input.logoUrl : null;

  return {
    orgName: input.orgName,
    logoUrl,
    accent,
    accentInk: darkenToContrast(accent, DOCUMENT_GROUND, MIN_INK_CONTRAST),
    fontHeading: font.heading,
    fontBody: font.body,
    ground: DOCUMENT_GROUND,
    ink: DOCUMENT_INK,
  };
}
